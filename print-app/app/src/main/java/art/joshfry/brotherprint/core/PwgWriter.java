package art.joshfry.brotherprint.core;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;

/** PWG Raster (image/pwg-raster), sgray 8-bit, the format IPP Everywhere / AirPrint printers take. */
public final class PwgWriter {
    private PwgWriter() {}

    public static void write(OutputStream out, Job job, List<PageSource> pages, Job.Progress progress) throws Exception {
        out.write("RaS2".getBytes(StandardCharsets.US_ASCII));
        int w = job.widthPx(), h = job.heightPx();
        int band = Math.max(1, Math.min(h, 4_000_000 / Math.max(1, w)));
        byte[] gray = new byte[band * w];
        byte[] prev = new byte[w], cur = new byte[w];
        for (int p = 0; p < pages.size(); p++) {
            out.write(header(job, pages.size()));
            PageSource src = pages.get(p);
            int repeat = -1;   // repeats of prev waiting to be written
            try {
                for (int y0 = 0; y0 < h; y0 += band) {
                    int rows = Math.min(band, h - y0);
                    src.band(y0, rows, gray);
                    for (int r = 0; r < rows; r++) {
                        int off = r * w;
                        for (int x = 0; x < w; x++) cur[x] = ((gray[off + x] & 0xFF) < job.threshold) ? 0 : (byte) 0xFF;
                        if (repeat >= 0 && repeat < 255 && Arrays.equals(cur, prev)) { repeat++; continue; }
                        if (repeat >= 0) writeLine(out, prev, repeat);
                        System.arraycopy(cur, 0, prev, 0, w);
                        repeat = 0;
                    }
                }
            } finally {
                src.close();
            }
            if (repeat >= 0) writeLine(out, prev, repeat);
            if (progress != null) progress.page(p + 1, pages.size());
        }
        out.flush();
    }

    /** One line, sent 1 + repeat times. Runs: 0..127 = next pixel n+1 times, 129..255 = 257-n literal pixels. */
    static void writeLine(OutputStream out, byte[] line, int repeat) throws IOException {
        out.write(repeat);
        int w = line.length, i = 0;
        while (i < w) {
            int run = 1;
            while (i + run < w && run < 128 && line[i + run] == line[i]) run++;
            if (run >= 2) {
                out.write(run - 1);
                out.write(line[i]);
                i += run;
            } else {
                int start = i, n = 0;
                while (i < w && n < 128) {
                    if (i + 1 < w && line[i + 1] == line[i]) break;
                    i++; n++;
                }
                if (n == 0) { i++; n = 1; }
                out.write(257 - n);
                out.write(line, start, n);
            }
        }
    }

    static int mediaPosition(String source) {
        String[] k = {"auto", "main", "alternate", "large-capacity", "manual", "envelope", "disc", "photo", "hagaki",
                "main-roll", "alternate-roll", "top", "middle", "bottom", "side", "left", "right", "center", "rear",
                "by-pass-tray", "tray-1", "tray-2", "tray-3", "tray-4", "tray-5", "tray-6", "tray-7", "tray-8", "tray-9", "tray-10"};
        for (int i = 0; i < k.length; i++) if (k[i].equals(source)) return i;
        return 0;
    }

    static byte[] header(Job job, int totalPages) {
        ByteBuffer b = ByteBuffer.allocate(1796);   // big-endian, zero filled
        str(b, 0, "PwgRaster");
        str(b, 128, job.ippType);
        b.putInt(276, job.dpi);
        b.putInt(280, job.dpi);
        b.putInt(324, mediaPosition(job.ippSource));
        b.putInt(340, 1);                         // NumCopies
        b.putInt(352, (int) Math.round(job.widthPt));
        b.putInt(356, (int) Math.round(job.heightPt));
        int w = job.widthPx(), h = job.heightPx();
        b.putInt(372, w);
        b.putInt(376, h);
        b.putInt(384, 8);                          // BitsPerColor
        b.putInt(388, 8);                          // BitsPerPixel
        b.putInt(392, w);                          // BytesPerLine
        b.putInt(396, 0);                          // chunky
        b.putInt(400, 18);                         // sGray
        b.putInt(420, 1);                          // NumColors
        b.putInt(452, totalPages);
        b.putInt(456, 1);                          // CrossFeedTransform
        b.putInt(460, 1);                          // FeedTransform
        b.putInt(472, w);                          // ImageBoxRight
        b.putInt(476, h);                          // ImageBoxBottom
        b.putInt(480, 0xFFFFFF);                   // AlternatePrimary
        str(b, 1732, String.format(java.util.Locale.US, "custom_%.2fx%.2fmm", job.widthHmm() / 100.0, job.heightHmm() / 100.0));
        return b.array();
    }

    private static void str(ByteBuffer b, int off, String s) {
        byte[] v = s.getBytes(StandardCharsets.US_ASCII);
        for (int i = 0; i < Math.min(63, v.length); i++) b.put(off + i, v[i]);
    }
}
