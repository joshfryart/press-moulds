package art.joshfry.brotherprint.core;

import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Just enough IPP 2.0 to ask the printer what it takes and to send one PWG Raster job. */
public final class Ipp {
    private Ipp() {}

    public static final int GET_PRINTER_ATTRIBUTES = 0x000B, PRINT_JOB = 0x0002;

    /** Answer from the printer: status code and attributes as readable strings. */
    public static final class Response {
        public int status;
        public final Map<String, List<String>> attrs = new LinkedHashMap<>();
        public boolean ok() { return status < 0x0100; }
        public String first(String name) { List<String> v = attrs.get(name); return v == null || v.isEmpty() ? "" : v.get(0); }
        public List<String> all(String name) { List<String> v = attrs.get(name); return v == null ? new ArrayList<>() : v; }
        public String statusText() {
            String m = first("status-message");
            return String.format("0x%04X %s%s", status, statusName(status), m.isEmpty() ? "" : " (" + m + ")");
        }
    }

    public static String statusName(int s) {
        switch (s) {
            case 0x0000: return "successful-ok";
            case 0x0001: return "successful-ok-ignored-or-substituted-attributes";
            case 0x0002: return "successful-ok-conflicting-attributes";
            case 0x0400: return "client-error-bad-request";
            case 0x0401: return "client-error-forbidden";
            case 0x0405: return "client-error-not-possible";
            case 0x040A: return "client-error-document-format-not-supported";
            case 0x040B: return "client-error-attributes-or-values-not-supported";
            case 0x0410: return "client-error-conflicting-attributes";
            case 0x0500: return "server-error-internal-error";
            case 0x0506: return "server-error-not-accepting-jobs";
            case 0x0507: return "server-error-busy";
            default: return "";
        }
    }

    // ---- encoding ----
    public static final class Req {
        final ByteArrayOutputStream b = new ByteArrayOutputStream();
        public Req(int op, int id) { b.write(2); b.write(0); s16(op); s32(id); }
        public Req group(int tag) { b.write(tag); return this; }
        public Req kw(String name, String v) { return val(0x44, name, bytes(v)); }
        public Req uri(String name, String v) { return val(0x45, name, bytes(v)); }
        public Req name(String name, String v) { return val(0x42, name, bytes(v)); }
        public Req mime(String name, String v) { return val(0x49, name, bytes(v)); }
        public Req charset(String name, String v) { return val(0x47, name, bytes(v)); }
        public Req lang(String name, String v) { return val(0x48, name, bytes(v)); }
        public Req integer(String name, int v) { return val(0x21, name, int4(v)); }
        public Req enumv(String name, int v) { return val(0x23, name, int4(v)); }
        public Req beginCol(String name) { return val(0x34, name, new byte[0]); }
        public Req member(String member) { return val(0x4A, "", bytes(member)); }
        public Req endCol() { return val(0x37, "", new byte[0]); }
        public Req val(int tag, String name, byte[] v) {
            b.write(tag); byte[] n = bytes(name); s16(n.length); b.write(n, 0, n.length); s16(v.length); b.write(v, 0, v.length);
            return this;
        }
        public byte[] end() { b.write(0x03); return b.toByteArray(); }
        private void s16(int v) { b.write(v >> 8); b.write(v); }
        private void s32(int v) { b.write(v >>> 24); b.write(v >>> 16); b.write(v >>> 8); b.write(v); }
    }

    static byte[] bytes(String s) { return s.getBytes(StandardCharsets.UTF_8); }
    static byte[] int4(int v) { return new byte[]{(byte) (v >>> 24), (byte) (v >>> 16), (byte) (v >>> 8), (byte) v}; }

    public static String printerUri(String host) { return "ipp://" + host + ":631/ipp/print"; }

    public static Req base(int op, String host) {
        return new Req(op, 1).group(0x01)
                .charset("attributes-charset", "utf-8")
                .lang("attributes-natural-language", "en")
                .uri("printer-uri", printerUri(host));
    }

    public static Response getAttributes(String host) throws IOException {
        Req r = base(GET_PRINTER_ATTRIBUTES, host);
        String[] want = {"printer-make-and-model", "printer-state", "printer-state-reasons", "printer-state-message",
                "document-format-supported", "media-source-supported", "media-type-supported", "media-size-supported",
                "media-col-ready", "media-ready", "media-col-supported", "pwg-raster-document-resolution-supported",
                "pwg-raster-document-type-supported", "copies-supported", "print-scaling-supported", "printer-uri-supported"};
        r.kw("requested-attributes", want[0]);
        for (int i = 1; i < want.length; i++) r.val(0x44, "", bytes(want[i]));
        return post(host, r.end(), null);
    }

    public interface Body { void write(OutputStream out) throws Exception; }

    /** Print-Job with a PWG Raster document and a custom media-col. */
    public static Response printPwg(String host, Job job, Body doc) throws IOException {
        Req r = base(PRINT_JOB, host)
                .name("requesting-user-name", "android")
                .name("job-name", job.name)
                .mime("document-format", "image/pwg-raster")
                .group(0x02)
                .kw("print-color-mode", "monochrome")
                .kw("sides", "one-sided")
                .beginCol("media-col")
                .member("media-size").beginCol("")
                .member("x-dimension").integer("", job.widthHmm())
                .member("y-dimension").integer("", job.heightHmm())
                .endCol();
        if (!job.ippSource.isEmpty()) r.member("media-source").kw("", job.ippSource);
        if (!job.ippType.isEmpty()) r.member("media-type").kw("", job.ippType);
        r.member("media-top-margin").integer("", 0).member("media-bottom-margin").integer("", 0)
                .member("media-left-margin").integer("", 0).member("media-right-margin").integer("", 0);
        r.endCol();
        return post(host, r.end(), doc);
    }

    static Response post(String host, byte[] head, Body doc) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL("http://" + host + ":631/ipp/print").openConnection();
        c.setConnectTimeout(8000);
        c.setReadTimeout(180_000);
        c.setDoOutput(true);
        c.setRequestMethod("POST");
        c.setRequestProperty("Content-Type", "application/ipp");
        if (doc != null) c.setChunkedStreamingMode(64 * 1024); else c.setFixedLengthStreamingMode(head.length);
        try (OutputStream out = c.getOutputStream()) {
            out.write(head);
            if (doc != null) {
                try { doc.write(out); } catch (IOException e) { throw e; } catch (Exception e) { throw new IOException(e.getMessage(), e); }
            }
        }
        int code = c.getResponseCode();
        if (code != 200) throw new IOException("Printer web answer " + code + " " + c.getResponseMessage());
        try (InputStream in = c.getInputStream()) { return parse(in); } finally { c.disconnect(); }
    }

    // ---- decoding ----
    public static Response parse(InputStream raw) throws IOException {
        DataInputStream in = new DataInputStream(raw);
        Response r = new Response();
        in.readUnsignedShort();            // version
        r.status = in.readUnsignedShort();
        in.readInt();                      // request id
        String last = null;
        List<String> colStack = new ArrayList<>();
        StringBuilder col = null;
        int depth = 0;
        while (true) {
            int tag = in.read();
            if (tag < 0 || tag == 0x03) break;
            if (tag < 0x10) continue;      // group start
            int nl = in.readUnsignedShort();
            byte[] nb = new byte[nl]; in.readFully(nb);
            int vl = in.readUnsignedShort();
            byte[] vb = new byte[vl]; in.readFully(vb);
            String name = new String(nb, StandardCharsets.UTF_8);
            if (depth > 0) {               // inside a collection: flatten to text
                if (tag == 0x4A) { col.append(new String(vb, StandardCharsets.UTF_8)).append('='); continue; }
                if (tag == 0x34) { col.append('{'); depth++; continue; }
                if (tag == 0x37) {
                    depth--;
                    if (depth == 0) { add(r, last, col.append('}').toString()); col = null; }
                    else col.append("} ");
                    continue;
                }
                col.append(text(tag, vb)).append(' ');
                continue;
            }
            if (!name.isEmpty()) last = name;
            if (tag == 0x34) { depth = 1; col = new StringBuilder("{"); continue; }
            add(r, last, text(tag, vb));
        }
        return r;
    }

    private static void add(Response r, String name, String v) {
        if (name == null) return;
        r.attrs.computeIfAbsent(name, k -> new ArrayList<>()).add(v);
    }

    static String text(int tag, byte[] v) {
        switch (tag) {
            case 0x21: case 0x23:
                return v.length == 4 ? String.valueOf(((v[0] & 0xFF) << 24) | ((v[1] & 0xFF) << 16) | ((v[2] & 0xFF) << 8) | (v[3] & 0xFF)) : "?";
            case 0x22: return v.length > 0 && v[0] != 0 ? "true" : "false";
            case 0x33:
                if (v.length == 8) return i4(v, 0) + "-" + i4(v, 4);
                return "?";
            case 0x32:
                if (v.length == 9) return i4(v, 0) + "x" + i4(v, 4) + (v[8] == 3 ? "dpi" : "dpcm");
                return "?";
            case 0x10: case 0x11: case 0x12: case 0x13: return "(none)";
            default: return new String(v, StandardCharsets.UTF_8);
        }
    }

    private static int i4(byte[] v, int o) {
        return ((v[o] & 0xFF) << 24) | ((v[o + 1] & 0xFF) << 16) | ((v[o + 2] & 0xFF) << 8) | (v[o + 3] & 0xFF);
    }
}
