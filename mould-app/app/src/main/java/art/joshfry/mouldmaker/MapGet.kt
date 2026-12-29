package art.joshfry.mouldmaker

import java.io.ByteArrayOutputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL
import java.security.MessageDigest
import java.util.zip.GZIPInputStream

/**
 * Fetches map tiles and place searches for the Maps page: from the four map services below and nowhere else, over https, naming the app as they ask.
 * What came once is kept on the phone, so a place seen before costs the services nothing and still opens with no internet.
 */
class MapGet(private val dir: File, private val now: () -> Long = System::currentTimeMillis, private val pause: (Long) -> Unit = Thread::sleep, private val limit: Long = 60_000_000, private val open: (String) -> HttpURLConnection = { URL(it).openConnection() as HttpURLConnection }) {
    class Got(val status: Int, val body: ByteArray)
    companion object {
        const val AGENT = "MouldMaker/0.1 (Android app)"
        private const val HOUR = 3_600_000L; private const val BIG = 12_000_000
        private val TILES = setOf("tiles.openfreemap.org", "vector.openstreetmap.org"); private val SEARCH = setOf("nominatim.openstreetmap.org", "photon.komoot.io")
        fun allowed(url: String): Boolean = try { URI(url).let { it.scheme == "https" && it.userInfo == null && it.port == -1 && (it.host in TILES || it.host in SEARCH) } } catch (e: Exception) { false }
    }
    private val turn = Any(); private var last = 0L                 // searches: one a second, the most the service allows

    fun get(url: String): Got {
        if (!allowed(url)) return Got(400, ByteArray(0))
        val u = URI(url); val tile = u.host in TILES && Regex("/\\d+/\\d+/\\d+\\.(pbf|mvt)$").containsMatchIn(u.path)
        val kept = File(dir, MessageDigest.getInstance("SHA-256").digest(url.toByteArray()).joinToString("") { "%02x".format(it) }); val good = if (tile) 14 * 24 * HOUR else if (u.host in SEARCH) 7 * 24 * HOUR else 6 * HOUR
        val age = now() - kept.lastModified(); if (kept.exists() && age in 0 until good) read(kept)?.let { return Got(200, it) }
        val r = try { if (u.host in SEARCH) synchronized(turn) { val wait = last + 1100 - now(); if (wait > 0) pause(wait); last = now(); ask(url) } else ask(url) } catch (e: Exception) { Got(0, ByteArray(0)) }
        val out = if (tile && (r.status == 404 || r.status == 204)) Got(200, ByteArray(0)) else r       // nothing on that square, like open sea
        if (out.status == 200) keep(kept, out.body) else if (kept.exists()) read(kept)?.let { return Got(200, it) }          // an old copy beats none
        return out
    }
    private fun ask(url: String): Got {
        val c = open(url)
        try {
            c.connectTimeout = 12_000; c.readTimeout = 20_000; c.instanceFollowRedirects = false; c.useCaches = false; c.setRequestProperty("User-Agent", AGENT)
            val s = c.responseCode; if (s != 200) return Got(s, ByteArray(0))
            val b = take(c.inputStream) ?: return Got(413, ByteArray(0)); if (b.size > 2 && b[0] == 0x1f.toByte() && b[1] == 0x8b.toByte()) return take(GZIPInputStream(b.inputStream()))?.let { Got(200, it) } ?: Got(413, ByteArray(0))
            return Got(200, b)
        } finally { c.disconnect() }
    }
    private fun take(i: java.io.InputStream): ByteArray? = i.use { val o = ByteArrayOutputStream(); val b = ByteArray(65536); while (true) { val n = it.read(b); if (n < 0) break; o.write(b, 0, n); if (o.size() > BIG) return null }; o.toByteArray() }
    private fun read(f: File): ByteArray? = try { f.readBytes() } catch (e: Exception) { null }
    @Synchronized private fun keep(f: File, b: ByteArray) {
        try { dir.mkdirs(); val t = File(dir, f.name + ".part"); t.writeBytes(b); t.setLastModified(now()); if (!t.renameTo(f)) t.delete()
            val all = dir.listFiles() ?: return; var sum = all.sumOf { it.length() }; if (sum > limit) for (x in all.sortedBy { it.lastModified() }) { if (sum <= limit * 2 / 3) break; if (x == f) continue; sum -= x.length(); x.delete() }
        } catch (e: Exception) { }                                   // no room: it is only a copy
    }
}
