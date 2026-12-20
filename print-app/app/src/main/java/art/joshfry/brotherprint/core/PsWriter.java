package art.joshfry.brotherprint.core;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;

/**
 * Builds a PJL + PostScript job (Brother BR-Script3) that sets an exact page size and holds each page
 * as a 1-bit image at the job's dpi. Sent raw to port 9100. Image data is RunLength + ASCII85, so the
 * stream is plain text and safe on any printer port.
 */
public final class PsWriter {
    private PsWriter() {}

    public static void write(OutputStream out, Job job, List<PageSource> pages, Job.Progress progress) throws Exception {
        int w = job.widthPx(), h = job.heightPx();
        String wp = num(job.widthPt), hp = num(job.heightPt);
        StringBuilder s = new StringBuilder();
        s.append("\u001B%-12345X@PJL JOB NAME=\"").append(job.name.replace('"', '\'')).append("\"\r\n");
        s.append("@PJL SET RESOLUTION=").append(job.dpi).append("\r\n");
        s.append("@PJL SET MEDIATYPE=").append(pjlMedia(job.paper)).append("\r\n");
        s.append("@PJL SET SOURCETRAY=").append(pjlTray(job.tray)).append("\r\n");
        s.append("@PJL ENTER LANGUAGE=POSTSCRIPT\r\n");
        s.append("%!PS-Adobe-3.0\n");
        s.append("%%Title: ").append(job.name).append('\n');
        s.append("%%Pages: ").append(pages.size()).append('\n');
        s.append("%%BoundingBox: 0 0 ").append(Math.round(job.widthPt)).append(' ').append(Math.round(job.heightPt)).append('\n');
        s.append("%%EndComments\n");
        // BPtry: dict -> bool. Tries setpagedevice and never stops the job if the printer says no.
        s.append("/BPtry { mark exch { setpagedevice } stopped { cleartomark $error /newerror false put false } { pop true } ifelse } bind def\n");
        String size = "/PageSize [" + wp + " " + hp + "] /ImagingBBox null";
        String feed = "manual".equals(job.tray) ? " /ManualFeed true" : ("tray1".equals(job.tray) ? " /ManualFeed false" : "");
        String media = " /MediaType (" + pjlMedia(job.paper) + ")";
        s.append("<< ").append(size).append(feed).append(media).append(" >> BPtry not {\n");
        s.append("  << ").append(feed).append(" >> BPtry pop\n");
        s.append("  << ").append(media).append(" >> BPtry pop\n");
        s.append("  << ").append(size).append(" >> BPtry pop\n");
        s.append("} if\n");
        // one image per page: w x h, 1 bit, top row first, filling the whole page
        s.append("/BPimg { /BPa currentfile /ASCII85Decode filter def /BPr BPa /RunLengthDecode filter def\n");
        s.append("  gsave ").append(wp).append(' ').append(hp).append(" scale\n");
        s.append("  ").append(w).append(' ').append(h).append(" 1 [").append(w).append(" 0 0 -").append(h).append(" 0 ").append(h).append("] BPr image\n");
        s.append("  grestore BPr flushfile BPa flushfile } bind def\n");
        s.append("%%EndProlog\n");
        out.write(s.toString().getBytes(StandardCharsets.ISO_8859_1));

        int rowBytes = (w + 7) / 8;
        int band = Math.max(1, Math.min(h, 4_000_000 / Math.max(1, w)));
        byte[] gray = new byte[band * w];
        byte[] bits = new byte[rowBytes];
        int thr = job.threshold;
        for (int p = 0; p < pages.size(); p++) {
            PageSource src = pages.get(p);
            String head = "%%Page: " + (p + 1) + " " + (p + 1) + "\nBPimg\n";
            out.write(head.getBytes(StandardCharsets.ISO_8859_1));
            Ascii85 a85 = new Ascii85(out);
            RunLength rle = new RunLength(a85);
            try {
                for (int y0 = 0; y0 < h; y0 += band) {
                    int rows = Math.min(band, h - y0);
                    src.band(y0, rows, gray);
                    for (int r = 0; r < rows; r++) {
                        packRow(gray, r * w, w, thr, bits);
                        rle.write(bits, 0, rowBytes);
                    }
                }
            } finally {
                src.close();
            }
            rle.finish();
            a85.finish();
            out.write("\nshowpage\n".getBytes(StandardCharsets.ISO_8859_1));
            if (progress != null) progress.page(p + 1, pages.size());
        }
        out.write(("%%EOF\n\u001B%-12345X@PJL EOJ NAME=\"" + job.name.replace('"', '\'') + "\"\r\n\u001B%-12345X")
                .getBytes(StandardCharsets.ISO_8859_1));
        out.flush();
    }

    /** 1 bit per pixel, 1 = white (PostScript DeviceGray). Pad bits are white. */
    static void packRow(byte[] gray, int off, int w, int thr, byte[] bits) {
        int n = bits.length;
        for (int i = 0; i < n; i++) bits[i] = (byte) 0xFF;
        for (int x = 0; x < w; x++) {
            if ((gray[off + x] & 0xFF) < thr) bits[x >> 3] &= (byte) ~(0x80 >> (x & 7));
        }
    }

    static String pjlMedia(String paper) {
        switch (paper) {
            case "thick": return "THICK";
            case "thicker": return "THICKER";
            default: return "REGULAR";
        }
    }

    static String pjlTray(String tray) {
        switch (tray) {
            case "manual": return "MANUAL";
            case "tray1": return "TRAY1";
            default: return "AUTO";
        }
    }

    static String num(double v) {
        String s = String.format(Locale.US, "%.3f", v);
        s = s.replaceAll("0+$", "");
        return s.endsWith(".") ? s.substring(0, s.length() - 1) : s;
    }

    /** PostScript RunLengthEncode (runs inside each write; 128 = end of data). */
    static final class RunLength {
        private final OutputStream out;
        RunLength(OutputStream out) { this.out = out; }

        void write(byte[] b, int off, int len) throws IOException {
            int end = off + len, i = off;
            byte[] lit = new byte[129];
            while (i < end) {
                int run = 1;
                while (i + run < end && run < 128 && b[i + run] == b[i]) run++;
                if (run >= 2) {
                    out.write(257 - run);
                    out.write(b[i]);
                    i += run;
                } else {
                    int n = 0;
                    while (i < end && n < 128) {
                        if (i + 1 < end && b[i + 1] == b[i] && (i + 2 >= end || b[i + 2] == b[i])) break;
                        lit[n++] = b[i++];
                    }
                    if (n == 0) { lit[n++] = b[i++]; }
                    out.write(n - 1);
                    out.write(lit, 0, n);
                }
            }
        }

        void finish() throws IOException { out.write(128); }
    }

    /** ASCII85 encoder, 75-character lines, ends with ~> */
    static final class Ascii85 extends OutputStream {
        private final OutputStream out;
        private final int[] buf = new int[4];
        private int n = 0, col = 0;
        private final byte[] five = new byte[5];

        Ascii85(OutputStream out) { this.out = out; }

        @Override public void write(int b) throws IOException {
            buf[n++] = b & 0xFF;
            if (n == 4) { emit(4); n = 0; }
        }

        private void emit(int count) throws IOException {
            long v = ((long) buf[0] << 24) | ((long) buf[1] << 16) | ((long) buf[2] << 8) | buf[3];
            if (count == 4 && v == 0) { put('z'); return; }
            for (int i = 4; i >= 0; i--) { five[i] = (byte) ('!' + (v % 85)); v /= 85; }
            for (int i = 0; i < count + 1; i++) put(five[i]);
        }

        private void put(int c) throws IOException {
            out.write(c);
            if (++col >= 75) { out.write('\n'); col = 0; }
        }

        void finish() throws IOException {
            if (n > 0) {
                for (int i = n; i < 4; i++) buf[i] = 0;
                emit(n);
                n = 0;
            }
            out.write('~'); out.write('>');
        }
    }
}
