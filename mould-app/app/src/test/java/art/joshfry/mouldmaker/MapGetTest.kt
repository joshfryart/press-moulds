package art.joshfry.mouldmaker

import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.zip.GZIPOutputStream
import org.junit.After
import org.junit.Assert.*
import org.junit.Test

/** MapGet with made-up answers. It never calls a real map service. */
class MapGetTest {
    private class Fake(u: String, val code: Int, val body: ByteArray) : HttpURLConnection(URL(u)) {
        val heads = HashMap<String, String>()
        override fun setRequestProperty(k: String, v: String) { heads[k] = v }
        override fun getResponseCode() = if (code == 0) throw IOException("no internet") else code
        override fun getInputStream() = ByteArrayInputStream(body)
        override fun connect() {}; override fun disconnect() {}; override fun usingProxy() = false
    }
    private val dir = File(System.getProperty("java.io.tmpdir"), "maps-test-" + System.nanoTime()); private var clock = 1_798_400_000_000L
    private val asked = mutableListOf<Fake>(); private val waits = mutableListOf<Long>(); private var code = 200; private var body = "tile".toByteArray()
    private fun maps(limit: Long = 60_000_000) = MapGet(dir, { clock }, { waits.add(it); clock += it }, limit) { u -> Fake(u, code, body).also { asked.add(it) } }
    @After fun down() { dir.deleteRecursively() }
    private val tile = "https://tiles.openfreemap.org/planet/20261220_080001_pt/14/1/2.pbf"; private val find = "https://nominatim.openstreetmap.org/search?format=jsonv2&q="

    @Test fun onlyTheMapServices() {
        for (u in listOf("http://tiles.openfreemap.org/planet", "https://example.com/14/1/2.pbf", "https://tiles.openfreemap.org.example.com/x", "https://a@tiles.openfreemap.org/x", "https://tiles.openfreemap.org:8443/x", "file:///etc/hosts", "nonsense", "https://example.com/?https://photon.komoot.io/")) { assertFalse(u, MapGet.allowed(u)); assertEquals(400, maps().get(u).status) }
        assertTrue(asked.isEmpty()); assertTrue(MapGet.allowed(tile)); assertTrue(MapGet.allowed("https://photon.komoot.io/api/?q=a"))
    }
    @Test fun keptOnThePhone() {
        val m = maps(); assertEquals("tile", String(m.get(tile).body)); assertEquals("tile", String(m.get(tile).body)); assertEquals(1, asked.size)
        assertEquals(MapGet.AGENT, asked[0].heads["User-Agent"]); assertFalse(asked[0].instanceFollowRedirects)
        code = 0; clock += 40L * 24 * 3_600_000; assertEquals("an old copy with no internet", "tile", String(m.get(tile).body)); assertEquals(2, asked.size)
        assertEquals(0, m.get(tile.replace("/2.pbf", "/3.pbf")).status)
    }
    @Test fun nothingThereIsAnEmptyTile() { code = 404; val r = maps().get(tile); assertEquals(200, r.status); assertEquals(0, r.body.size); assertEquals(404, maps().get("https://tiles.openfreemap.org/planet").status) }
    @Test fun squeezedAnswers() { body = ByteArrayOutputStream().also { o -> GZIPOutputStream(o).use { it.write("squeezed".toByteArray()) } }.toByteArray(); assertEquals("squeezed", String(maps().get(tile).body)) }
    @Test fun oneSearchASecond() { val m = maps(); m.get(find + "a"); clock += 300; m.get(find + "b"); assertEquals(listOf(800L), waits); m.get(find + "a"); assertEquals("asked again", 2, asked.size) }
    @Test fun staysSmall() { body = ByteArray(1000); val m = maps(5000); for (i in 1..12) { clock += 1000; m.get(tile.replace("/2.pbf", "/$i.pbf")) }; assertTrue((dir.listFiles() ?: emptyArray()).sumOf { it.length() } <= 5000); val n = asked.size; m.get(tile.replace("/2.pbf", "/12.pbf")); assertEquals("the newest is kept", n, asked.size) }
}
