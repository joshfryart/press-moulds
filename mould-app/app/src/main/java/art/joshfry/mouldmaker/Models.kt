package art.joshfry.mouldmaker

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.FaceDetector
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.RandomAccessFile
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap

/**
 * Portrait files (depth model, ONNX Runtime wasm): downloaded once from this app's own repo into app storage,
 * checked by SHA-256, then read by the page in chunks. Only the photo's depth is worked out, on the phone;
 * the photo itself never leaves the page. Face finding uses Android's own face detector, also on the phone.
 */
object Models {
    private const val BASE = "https://raw.githubusercontent.com/joshfryart/press-moulds/"
    private class Job { @Volatile var state = "getting"; @Volatile var got = 0L; @Volatile var total = 0L; @Volatile var err = "" }
    private val jobs = ConcurrentHashMap<String, Job>()
    private fun dir(c: Context) = File(c.filesDir, "models").apply { mkdirs() }
    private fun okSha(s: String) = Regex("^[0-9a-f]{64}$").matches(s)

    /** {state: ready|getting|error, got, total, err}; starts the download the first time it is asked. */
    fun status(c: Context, url: String, sha: String): String {
        val o = JSONObject()
        if (!okSha(sha) || !url.startsWith(BASE) || url.contains("..")) return o.put("state", "error").put("err", "bad file").toString()
        val f = File(dir(c), sha)
        if (f.isFile) return o.put("state", "ready").put("got", f.length()).put("total", f.length()).toString()
        var j = jobs[sha]
        if (j == null || j.state == "error") {
            j = Job(); jobs[sha] = j
            val job = j
            Thread { fetch(c, url, sha, job) }.start()
        }
        return o.put("state", j.state).put("got", j.got).put("total", j.total).put("err", j.err).toString()
    }

    private fun fetch(c: Context, url: String, sha: String, j: Job) {
        val part = File(dir(c), "$sha.part")
        try {
            var u = URL(url); var conn: HttpURLConnection? = null
            for (i in 0 until 5) {                                    // follow redirects, https only
                val k = u.openConnection() as HttpURLConnection
                k.instanceFollowRedirects = false; k.connectTimeout = 15_000; k.readTimeout = 60_000
                k.setRequestProperty("User-Agent", "MouldMaker")
                val code = k.responseCode
                if (code in 300..399) { val n = URL(u, k.getHeaderField("Location") ?: throw Exception("no redirect")); k.disconnect(); require(n.protocol == "https") { "not https" }; u = n; continue }
                if (code != 200) { k.disconnect(); throw Exception("HTTP $code") }
                conn = k; break
            }
            val k = conn ?: throw Exception("too many redirects")
            j.total = k.contentLengthLong
            val md = MessageDigest.getInstance("SHA-256")
            k.inputStream.use { inp -> part.outputStream().use { out ->
                val b = ByteArray(1 shl 16)
                while (true) { val n = inp.read(b); if (n < 0) break; out.write(b, 0, n); md.update(b, 0, n); j.got += n }
            } }
            val got = md.digest().joinToString("") { "%02x".format(it) }
            if (got != sha) throw Exception("the file did not check out")
            if (!part.renameTo(File(dir(c), sha))) throw Exception("could not keep the file")
            j.state = "ready"
        } catch (e: Exception) { part.delete(); j.err = e.message ?: "download failed"; j.state = "error" }
    }

    /** Part of a downloaded file, as base64. */
    fun chunk(c: Context, sha: String, off: Long, len: Int): String {
        if (!okSha(sha)) return ""
        val f = File(dir(c), sha); if (!f.isFile) return ""
        RandomAccessFile(f, "r").use { r ->
            if (off >= r.length()) return ""
            val n = minOf(len.toLong(), r.length() - off).toInt(); val b = ByteArray(n)
            r.seek(off); r.readFully(b); return Base64.encodeToString(b, Base64.NO_WRAP)
        }
    }

    /** Faces in a small JPEG (from the page): [{x, y, d, c}] = eye midpoint, eye distance (pixels of that JPEG), confidence. */
    fun faces(b64: String): String {
        val a = JSONArray()
        try {
            val bytes = Base64.decode(b64, Base64.DEFAULT)
            val src = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return "[]"
            val w = src.width and 1.inv(); if (w < 2 || src.height < 2) return "[]"
            val bm = src.copy(Bitmap.Config.RGB_565, false).let { if (it.width != w) Bitmap.createBitmap(it, 0, 0, w, it.height) else it }
            val found = arrayOfNulls<FaceDetector.Face>(5)
            val n = FaceDetector(w, bm.height, found.size).findFaces(bm, found)
            val p = android.graphics.PointF()
            for (i in 0 until n) { val f = found[i] ?: continue; f.getMidPoint(p)
                a.put(JSONObject().put("x", p.x.toDouble()).put("y", p.y.toDouble()).put("d", f.eyesDistance().toDouble()).put("c", f.confidence().toDouble())) }
        } catch (e: Exception) { }
        return a.toString()
    }
}
