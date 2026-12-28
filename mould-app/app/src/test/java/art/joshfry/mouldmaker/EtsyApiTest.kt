package art.joshfry.mouldmaker

import java.net.InetAddress
import java.net.ServerSocket
import java.net.URLDecoder
import java.security.MessageDigest
import java.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test

/** EtsyApi against a small stand-in for Etsy on this computer, written from Etsy's own API reference. It never calls the real Etsy. */
class EtsyApiTest {
    private class Hit(val method: String, val path: String, val query: String, val head: Map<String, String>, val body: ByteArray) { val form get() = parse(String(body)) }
    companion object { fun parse(s: String) = s.split("&").filter { it.contains("=") }.associate { it.substringBefore("=") to URLDecoder.decode(it.substringAfter("="), "UTF-8") } }

    private val map = HashMap<String, String>()
    private val vault = object : EtsyVault { override fun get(k: String) = map[k]; override fun set(k: String, v: String?) { if (v == null) map.remove(k) else map[k] = v } }
    private val hits = mutableListOf<Hit>()
    private lateinit var server: Server
    private lateinit var api: EtsyApi
    private var clock = 1_798_400_000_000L                          // Dec 2026
    private val waits = mutableListOf<Long>()
    private var special: (Hit) -> Pair<Int, String>? = { null }     // a test's own answer, tried first
    private var tokens = 0

    /** A few lines of web server: one request per connection. (The JDK's own one is not on Android's class path.) */
    private inner class Server {
        private val sock = ServerSocket(0, 50, InetAddress.getByName("127.0.0.1")); val port = sock.localPort
        private val loop = Thread { while (!sock.isClosed) { val c = try { sock.accept() } catch (e: Exception) { break }; try { c.use { serve(it) } } catch (e: Exception) { } } }.apply { isDaemon = true; start() }
        private fun serve(c: java.net.Socket) {
            val i = c.getInputStream().buffered()
            fun line(): String { val b = java.io.ByteArrayOutputStream(); while (true) { val x = i.read(); if (x < 0 || x == 10) break; if (x != 13) b.write(x) }; return b.toString("UTF-8") }
            val (method, target) = line().split(" "); val head = HashMap<String, String>()
            while (true) { val l = line(); if (l.isEmpty()) break; head[l.substringBefore(":").lowercase()] = l.substringAfter(":").trim() }
            val body = ByteArray((head["content-length"] ?: "0").toInt()); java.io.DataInputStream(i).readFully(body)
            val h = Hit(method, java.net.URI(target).path, target.substringAfter("?", ""), head, body); hits.add(h)
            val (code, text) = special(h) ?: answer(h); if (code == 0) return
            val b = text.toByteArray(); val o = c.getOutputStream()
            o.write("HTTP/1.1 $code X\r\nContent-Type: application/json\r\nContent-Length: ${b.size}\r\nConnection: close\r\n${if (code == 429) "Retry-After: 3\r\n" else ""}\r\n".toByteArray()); o.write(b); o.flush()
        }
        fun stop() { sock.close(); loop.join(2000) }       // wait, or it can still take one more call after the close
    }
    @Before fun up() {
        server = Server(); val u = "http://127.0.0.1:${server.port}"
        api = EtsyApi(vault, u, u, { clock }, { waits.add(it) })
    }
    @After fun down() = server.stop()

    private fun answer(h: Hit): Pair<Int, String> {
        if (h.path == "/v3/public/oauth/token") { tokens++; return 200 to """{"access_token":"77.a$tokens","token_type":"Bearer","expires_in":3600,"refresh_token":"77.r$tokens"}""" }
        if (h.head["x-api-key"] != "keystring12:secret9") return 403 to """{"error":"bad key"}"""
        if (h.head["authorization"] != "Bearer 77.a$tokens") return 401 to """{"error":"invalid_token"}"""
        return when (h.method + " " + h.path) {
            "GET /v3/application/users/me" -> 200 to """{"user_id":77,"shop_id":5}"""
            "GET /v3/application/shops/5" -> 200 to """{"shop_id":5,"shop_name":"TestShop","currency_code":"CAD"}"""
            "GET /v3/application/shops/5/shipping-profiles" -> 200 to """{"count":2,"results":[{"shipping_profile_id":901,"title":"Canada and US","profile_type":"manual"},{"shipping_profile_id":902,"title":"Canada Post","profile_type":"calculated"}]}"""
            "GET /v3/application/shops/5/readiness-state-definitions" -> 200 to """{"count":2,"results":[{"readiness_state_id":31,"readiness_state":"ready_to_ship","min_processing_days":1,"max_processing_days":3},{"readiness_state_id":32,"readiness_state":"made_to_order","processing_days_display_label":"1 to 2 weeks"}]}"""
            "GET /v3/application/shops/5/sections" -> 200 to """{"count":1,"results":[{"shop_section_id":71,"title":"Dune"}]}"""
            "GET /v3/application/seller-taxonomy/nodes" -> 200 to """{"results":[{"id":1,"name":"Accessories","children":[{"id":2,"name":"Necklaces","children":[]}]},{"id":10,"name":"Jewelry","children":[{"id":11,"name":"Necklaces","children":[{"id":12,"name":"Pendant Necklaces","children":[]}]},{"id":13,"name":"Earrings","children":[]}]}]}"""
            "POST /v3/application/shops/5/listings" -> if (h.form["readiness_state_id"] == null) 400 to """{"error":"A readiness_state_id is required for physical listings."}"""
                else if (h.form["shipping_profile_id"] == "902" && listOf("item_weight", "item_length", "item_width", "item_height", "item_weight_unit", "item_dimensions_unit").any { h.form[it].isNullOrEmpty() })
                    400 to """{"error":"Could not set a calculated shipping profile to the listing. The listing is missing 'item_weight', 'item_length', 'item_width', 'item_height', 'item_weight_unit' or 'item_dimensions_unit'."}""" else 201 to """{"listing_id":4242,"state":"draft"}"""
            "POST /v3/application/shops/5/listings/4242/images" -> 201 to """{"listing_image_id":${600 + hits.count { it.path.endsWith("/images") }}}"""
            "GET /v3/application/listings/4242/images" -> 200 to """{"results":[{"listing_image_id":602,"rank":2},{"listing_image_id":601,"rank":1}]}"""
            "GET /v3/application/shops/5/listings" -> 200 to """{"results":[{"listing_id":4242,"title":"Moire","original_creation_timestamp":1798400000}]}"""
            else -> 404 to """{"error":"no such page"}"""
        }
    }
    private fun signIn() {
        api.keep("keystring12", "secret9"); val q = parse(api.signInUrl().substringAfter("?")); api.signInDone("thecode", q["state"], null)
    }
    private fun piece() = JSONObject().put("title", "Moire & co").put("description", "Line 1\nLine 2").put("price", "25.00").put("quantity", 3).put("ship", "901").put("ready", "31").put("kind", "pendant")
        .put("tags", JSONArray(listOf("clay pendant", "math art"))).put("materials", JSONArray(listOf("Polymer clay")))
    private fun fails(f: () -> Unit): EtsyError { try { f() } catch (e: EtsyError) { return e }; fail("should have failed"); throw Error() }

    @Test fun signInAsksOnlyForWhatItNeedsAndProvesItself() {
        api.keep("keystring12", "secret9"); val u = api.signInUrl(); val q = parse(u.substringAfter("?"))
        assertTrue(u.contains("/oauth/connect?")); assertEquals("listings_r listings_w shops_r", q["scope"]); assertEquals("S256", q["code_challenge_method"]); assertEquals(EtsyApi.RETURN, q["redirect_uri"]); assertFalse(u.contains("secret9"))
        api.signInDone("thecode", q["state"], null)
        val f = hits.single().form; assertEquals("authorization_code", f["grant_type"]); assertEquals("thecode", f["code"]); assertTrue(f["code_verifier"]!!.length in 43..128)
        assertEquals(q["code_challenge"], Base64.getUrlEncoder().withoutPadding().encodeToString(MessageDigest.getInstance("SHA-256").digest(f["code_verifier"]!!.toByteArray())))
        assertTrue(api.signedIn)
    }
    @Test fun aSignInNotStartedHereIsRefused() {
        api.keep("keystring12", "secret9"); val q = parse(api.signInUrl().substringAfter("?"))
        fails { api.signInDone("x", "somethingelse", null) }; fails { api.signInDone(null, q["state"], "access_denied") }; fails { api.signInDone("x", q["state"], null) }      // used up
        assertTrue(hits.isEmpty()); assertFalse(api.signedIn)
    }
    @Test fun readsTheShop() {
        signIn(); val r = api.call("load", JSONObject())
        assertEquals("TestShop", r.getString("shop")); assertEquals("901", r.getJSONArray("ship").getJSONObject(0).getString("id")); assertEquals("1 to 3 days", r.getJSONArray("ready").getJSONObject(0).getString("name")); assertEquals("1 to 2 weeks, made to order", r.getJSONArray("ready").getJSONObject(1).getString("name"))
    }
    @Test fun aPieceGoesInItsShopSection() {
        signIn(); val s = api.call("load", JSONObject()).getJSONArray("sections").getJSONObject(0); assertEquals("Dune", s.getString("name")); api.call("create", piece().put("quantity", 1).put("section", s.getString("id"))); assertEquals("71", hits.last().form["shop_section_id"]); assertEquals("1", hits.last().form["quantity"])
        api.call("create", piece().put("section", 0)); assertFalse(hits.last().form.containsKey("shop_section_id"))
        special = { if (it.path.endsWith("/sections")) 404 to "{}" else null }; assertEquals(0, api.call("load", JSONObject()).getJSONArray("sections").length())
    }
    @Test fun calculatedShippingNeedsWeightAndSize() {      // the real Etsy's words, Dec 28
        signIn(); val s = api.call("load", JSONObject()).getJSONArray("ship"); assertFalse(s.getJSONObject(0).getBoolean("calc")); assertTrue(s.getJSONObject(1).getBoolean("calc"))
        val e = fails { api.call("create", piece().put("ship", "902")) }; assertEquals(400, e.status); assertTrue(e.sure); assertTrue(e.why.contains("calculated shipping profile"))
        fails { api.call("create", piece().put("ship", "902").put("size", JSONObject().put("g", 20).put("l", 10).put("w", 0).put("h", 1))) }
        api.call("create", piece().put("ship", "902").put("size", JSONObject().put("g", 20).put("l", 11.5).put("w", 6).put("h", 0.9))); val f = hits.last().form
        assertEquals(listOf("20", "g", "11.5", "6", "0.9", "cm"), listOf("item_weight", "item_weight_unit", "item_length", "item_width", "item_height", "item_dimensions_unit").map { f[it] })
        api.call("create", piece().put("size", JSONObject.NULL)); assertFalse(hits.last().form.containsKey("item_weight"))
    }
    @Test fun shopNotOpenYet() { signIn(); special = { if (it.path.endsWith("/users/me")) 200 to """{"user_id":77,"shop_id":null}""" else null }; assertTrue(fails { api.call("load", JSONObject()) }.why.contains("not open yet")) }
    @Test fun makesADraftAndNeverPublishes() {
        signIn(); assertEquals("4242", api.call("create", piece()).getString("id")); val f = hits.last().form
        assertEquals("12", f["taxonomy_id"]); assertEquals("i_did", f["who_made"]); assertEquals("2020_2026", f["when_made"]); assertEquals("901", f["shipping_profile_id"]); assertEquals("31", f["readiness_state_id"]); assertEquals("clay pendant,math art", f["tags"]); assertEquals("Line 1\nLine 2", f["description"]); assertEquals("Moire & co", f["title"]); assertEquals("false", f["should_auto_renew"])
        assertTrue(hits.none { it.method == "PATCH" || it.method == "PUT" || it.method == "DELETE" || it.form["state"] == "active" })
    }
    @Test fun earringsGoUnderEarrings() { signIn(); api.call("create", piece().put("kind", "pair")); assertEquals("13", hits.last().form["taxonomy_id"]) }
    @Test fun triesTheYearBeforeWhenEtsyHasNotRenamedIt() {
        signIn(); special = { if (it.method == "POST" && it.path.endsWith("/listings") && it.form["when_made"] == "2020_2026") 400 to """{"error":"Invalid value for when_made"}""" else null }
        api.call("create", piece()); assertEquals("2020_2025", hits.last().form["when_made"])
    }
    @Test fun sendsAPhotoWhole() {
        signIn(); val jpg = ByteArray(300_000) { (it * 7).toByte() }; val r = api.call("image", JSONObject().put("id", "4242").put("rank", 1).put("name", "a b\".jpg"), jpg)
        assertEquals("601", r.getString("id")); val h = hits.last(); val b = h.head["content-type"]!!.substringAfter("boundary="); val s = String(h.body, Charsets.ISO_8859_1)
        assertTrue(s.startsWith("--$b\r\n")); assertTrue(s.endsWith("\r\n--$b--\r\n")); assertTrue(s.contains("name=\"rank\"\r\n\r\n1\r\n")); assertTrue(s.contains("filename=\"a_b_.jpg\"")); assertTrue(s.contains(String(jpg, Charsets.ISO_8859_1)))
    }
    @Test fun listsPhotosAndDrafts() {
        signIn(); assertEquals("601", api.call("images", JSONObject().put("id", "4242")).getJSONArray("images").getJSONObject(0).getString("id"))
        val d = api.call("drafts", JSONObject()).getJSONArray("drafts").getJSONObject(0); assertEquals("4242", d.getString("id")); assertEquals(1798400000L, d.getLong("made"))
    }
    @Test fun anOldSignInIsRenewed() { signIn(); clock += 2 * 3600_000; api.call("load", JSONObject()); assertEquals("refresh_token", hits[1].form["grant_type"]); assertEquals("77.r1", hits[1].form["refresh_token"]); assertEquals("77.r2", map["refresh"]) }
    @Test fun aRefusedSignInIsRenewedOnce() { signIn(); map["access"] = "77.old"; api.call("load", JSONObject()); assertEquals(2, tokens) }
    @Test fun after90DaysItAsksToSignInAgain() { signIn(); clock += 95L * 24 * 3600_000; special = { if (it.path.endsWith("/token")) 400 to """{"error":"invalid_grant"}""" else null }; val e = fails { api.call("load", JSONObject()) }; assertTrue(e.signIn); assertFalse(api.signedIn); assertTrue(api.hasKeys) }
    @Test fun tooManyAtOnceWaits() { signIn(); var n = 0; special = { if (it.path.endsWith("/images") && n++ < 1) 429 to "{}" else null }; api.call("image", JSONObject().put("id", "4242").put("rank", 1), ByteArray(10)); assertEquals(listOf(3000L), waits) }
    @Test fun aLostAnswerIsNotCalledAFailure() {        // the page then looks for the draft before making another
        signIn(); api.call("create", piece()); special = { if (it.method == "POST" && it.path.endsWith("/listings")) 0 to "" else null }; val e = fails { api.call("create", piece()) }; assertFalse(e.sure); assertEquals(0, e.status)
        special = { if (it.method == "POST" && it.path.endsWith("/listings")) 503 to "" else null }; assertFalse(fails { api.call("create", piece()) }.sure)
        special = { if (it.method == "POST" && it.path.endsWith("/listings")) 400 to """{"error":"Title is too long"}""" else null }; val x = fails { api.call("create", piece()) }; assertTrue(x.sure); assertTrue(x.why.contains("Title is too long"))
    }
    @Test fun noInternetIsSure() { signIn(); api.call("create", piece()); server.stop(); val e = fails { api.call("create", piece()) }; assertTrue(e.sure); assertEquals(0, e.status) }
    @Test fun forgetClearsAll() { signIn(); api.call("load", JSONObject()); api.forget(); assertTrue(map.isEmpty()) }
    @Test fun aNewKeyEndsTheOldSignIn() { signIn(); api.keep("anotherkey1", "secret8"); assertFalse(api.signedIn); fails { api.keep("not a key!", "x") } }
}
