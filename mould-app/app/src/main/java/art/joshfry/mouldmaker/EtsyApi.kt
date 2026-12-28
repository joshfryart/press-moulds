package art.joshfry.mouldmaker

import java.io.ByteArrayOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import org.json.JSONArray
import org.json.JSONObject

/** Why Etsy said no. sure = the request was turned down, so nothing was made; not sure = no clear answer, it may have gone through. */
class EtsyError(val why: String, val status: Int = 0, val sure: Boolean = true, val signIn: Boolean = false) : Exception(why)

/** Where the key and the sign-in are kept. On the phone that is Etsy.kt (locked by Android's keystore); tests use a plain map. */
interface EtsyVault { operator fun get(k: String): String?; operator fun set(k: String, v: String?) }

/**
 * Etsy's Open API v3, only what a draft needs: sign in, read the shop, make a draft, send its photos. There is no publish here on purpose.
 * Plain Java so it can be tested on a computer against a stand-in server.
 */
class EtsyApi(private val vault: EtsyVault, private val base: String = "https://api.etsy.com", private val site: String = "https://www.etsy.com",
              private val now: () -> Long = System::currentTimeMillis, private val pause: (Long) -> Unit = { Thread.sleep(it) }) {
    companion object {
        const val RETURN = "https://joshfryart.github.io/press-moulds/etsy.html"
        const val SCOPES = "listings_r listings_w shops_r"
        private val WORDS = mapOf(
            "pendant" to listOf("Pendant Necklaces", "Pendants", "Necklaces"), "pair" to listOf("Dangle & Drop Earrings", "Dangle Earrings", "Drop Earrings", "Earrings"),
            "charm" to listOf("Charms", "Pendants"), "fridge magnet" to listOf("Magnets", "Refrigerator Magnets"), "ornament" to listOf("Ornaments & Accents", "Ornaments"), "button" to listOf("Buttons"))
    }

    val hasKeys get() = !vault["key"].isNullOrEmpty() && !vault["secret"].isNullOrEmpty()
    val signedIn get() = hasKeys && !vault["refresh"].isNullOrEmpty()
    val shopName get() = vault["shopName"] ?: ""
    val currency get() = vault["currency"] ?: ""

    fun keep(key: String, secret: String) {
        if (!key.matches(Regex("[A-Za-z0-9]{8,64}")) || !secret.matches(Regex("[A-Za-z0-9]{4,64}"))) throw EtsyError("That does not look like an Etsy key. Copy both parts again.")
        if (key != vault["key"]) signOut()
        vault["key"] = key; vault["secret"] = secret
    }
    fun signOut() { for (k in listOf("access", "refresh", "until", "shop", "shopName", "currency", "verifier", "state", "kinds")) vault[k] = null }
    fun forget() { signOut(); vault["key"] = null; vault["secret"] = null }

    // ---- sign in: PKCE, so the code Etsy sends back is no use to anyone else
    private fun random(n: Int): String { val b = ByteArray(n); SecureRandom().nextBytes(b); return Base64.getUrlEncoder().withoutPadding().encodeToString(b) }
    fun signInUrl(): String {
        if (!hasKeys) throw EtsyError("Save your Etsy key first")
        val v = random(48); val st = random(18); vault["verifier"] = v; vault["state"] = st
        val ch = Base64.getUrlEncoder().withoutPadding().encodeToString(MessageDigest.getInstance("SHA-256").digest(v.toByteArray()))
        return "$site/oauth/connect?" + form(mapOf("response_type" to "code", "client_id" to vault["key"]!!, "redirect_uri" to RETURN, "scope" to SCOPES, "state" to st, "code_challenge" to ch, "code_challenge_method" to "S256"))
    }
    /** The browser came back. Only the answer to our own question counts, once. */
    fun signInDone(code: String?, state: String?, error: String?) {
        val want = vault["state"]; val v = vault["verifier"]
        if (want.isNullOrEmpty() || v.isNullOrEmpty() || state != want) throw EtsyError("That sign-in was not started here. Tap Sign in on Etsy again.")
        vault["state"] = null; vault["verifier"] = null
        if (code.isNullOrEmpty()) throw EtsyError(if (error == "access_denied") "You said no on Etsy, so nothing changed." else "Etsy did not sign you in" + (if (error.isNullOrEmpty()) "." else ": $error"))
        token(mapOf("grant_type" to "authorization_code", "client_id" to vault["key"]!!, "redirect_uri" to RETURN, "code" to code, "code_verifier" to v))
    }
    private fun token(f: Map<String, String>) {
        val r = send("POST", "/v3/public/oauth/token", form(f).toByteArray(), "application/x-www-form-urlencoded", false)
        vault["access"] = r.getString("access_token"); vault["refresh"] = r.getString("refresh_token")
        vault["until"] = (now() + r.optLong("expires_in", 3600) * 1000 - 120_000).toString()
    }
    @Synchronized private fun fresh(force: Boolean = false): String {
        val again = "Etsy needs you to sign in again. Settings, then Etsy."
        val r = vault["refresh"]; if (r.isNullOrEmpty()) throw EtsyError(again, 401, signIn = true)
        if (force || (vault["until"]?.toLongOrNull() ?: 0) < now()) {
            try { token(mapOf("grant_type" to "refresh_token", "client_id" to vault["key"]!!, "refresh_token" to r)) }
            catch (e: EtsyError) { if (e.status == 400 || e.status == 401) { vault["refresh"] = null; vault["access"] = null; throw EtsyError(again, 401, signIn = true) }; throw EtsyError(e.why, e.status, true) }
        }
        return vault["access"]!!
    }

    // ---- requests
    private fun enc(s: String) = URLEncoder.encode(s, "UTF-8")
    private fun form(m: Map<String, String>) = m.entries.joinToString("&") { enc(it.key) + "=" + enc(it.value) }
    private fun send(method: String, path: String, body: ByteArray?, type: String?, auth: Boolean, tries: Int = 0): JSONObject {
        val tok = if (auth) fresh() else null
        var sent = false; val code: Int; val txt: String; val c: HttpURLConnection
        try {
            c = (URL(base + path).openConnection() as HttpURLConnection).apply {
                requestMethod = method; connectTimeout = 20_000; readTimeout = 60_000; instanceFollowRedirects = false; setRequestProperty("Accept", "application/json")
                if (auth) { setRequestProperty("x-api-key", vault["key"] + ":" + vault["secret"]); setRequestProperty("Authorization", "Bearer $tok") }
                if (body != null) { doOutput = true; setRequestProperty("Content-Type", type); setFixedLengthStreamingMode(body.size) }
            }
            c.connect(); sent = true
            if (body != null) c.outputStream.use { it.write(body) }
            code = c.responseCode
            txt = (if (code < 400) c.inputStream else c.errorStream)?.use { it.readBytes().toString(Charsets.UTF_8) } ?: ""
        } catch (e: IOException) { throw EtsyError(if (sent) "Etsy did not answer. Check the internet and try again." else "Could not reach Etsy. Check the internet and try again.", 0, !sent || method == "GET") }
        if (code in 200..299) return if (txt.isBlank()) JSONObject() else try { JSONObject(txt) } catch (e: Exception) { throw EtsyError("Etsy sent back something odd. Try again.", code, false) }
        val j = try { JSONObject(txt) } catch (e: Exception) { JSONObject() }
        val say = listOf(j.optString("error_description"), j.optString("error"), j.optString("message")).firstOrNull { it.isNotBlank() }?.take(240) ?: ""
        if (code == 429 && tries < 3) { pause(((c.getHeaderField("retry-after")?.toLongOrNull() ?: 2L).coerceIn(1, 20)) * 1000); return send(method, path, body, type, auth, tries + 1) }
        if (code == 401 && auth && tries == 0) { fresh(true); return send(method, path, body, type, auth, 1) }
        throw when {
            code >= 500 -> EtsyError("Etsy is having trouble ($code). Try again in a bit.", code, method == "GET")
            code == 429 -> EtsyError("Etsy says that is too many at once. Wait a minute, then try again.", code)
            code == 401 && auth -> EtsyError("Etsy needs you to sign in again. Settings, then Etsy.", code, signIn = true)
            code == 403 -> EtsyError("Etsy said no: " + say.ifBlank { "your key may not be approved yet" }, code)
            code == 404 -> EtsyError("Etsy could not find that", code)
            else -> EtsyError("Etsy said: " + say.ifBlank { "error $code" }, code)
        }
    }
    private fun get(path: String) = send("GET", "/v3/application$path", null, null, true)
    private fun rows(j: JSONObject) = j.optJSONArray("results").let { a -> if (a == null) emptyList() else (0 until a.length()).map { a.getJSONObject(it) } }

    private fun shop(): String {
        vault["shop"]?.takeIf { it.isNotEmpty() }?.let { return it }
        val id = get("/users/me").optLong("shop_id"); if (id <= 0) throw EtsyError("Your Etsy shop is not open yet. Finish opening it on Etsy, then try again.")
        val s = get("/shops/$id"); vault["shopName"] = s.optString("shop_name"); vault["currency"] = s.optString("currency_code"); vault["shop"] = id.toString(); return id.toString()
    }

    /** One job for the page, by name. */
    fun call(op: String, o: JSONObject, photo: ByteArray? = null): JSONObject = when (op) {
        "load" -> { vault["shop"] = null; load() }
        "create" -> create(o)
        "image" -> image(o.getString("id"), o.getInt("rank"), o.optString("name", "photo.jpg"), photo ?: throw EtsyError("No photo to send"))
        "images" -> JSONObject().put("images", JSONArray(rows(get("/listings/${num(o.getString("id"))}/images")).map { JSONObject().put("id", it.optLong("listing_image_id").toString()).put("rank", it.optInt("rank")) }.sortedBy { it.optInt("rank") }))
        "drafts" -> JSONObject().put("drafts", JSONArray(rows(get("/shops/${shop()}/listings?state=draft&limit=100&sort_on=created&sort_order=desc")).map {
            JSONObject().put("id", it.optLong("listing_id").toString()).put("title", it.optString("title")).put("made", it.optLong("original_creation_timestamp", it.optLong("creation_timestamp", it.optLong("created_timestamp")))) }))
        else -> throw EtsyError("Unknown job $op")
    }
    private fun num(s: String): String = s.takeIf { it.matches(Regex("\\d{1,19}")) } ?: throw EtsyError("Bad number")

    private fun load(): JSONObject {
        val id = shop()
        val ship = rows(get("/shops/$id/shipping-profiles")).filter { !it.optBoolean("is_deleted") }.map { JSONObject().put("id", it.optLong("shipping_profile_id").toString()).put("name", it.optString("title")).put("calc", it.optString("profile_type") == "calculated") }
        val ready = rows(get("/shops/$id/readiness-state-definitions")).map { val a = it.optInt("min_processing_days", it.optInt("min_processing_time")); val b = it.optInt("max_processing_days", it.optInt("max_processing_time"))
            JSONObject().put("id", it.optLong("readiness_state_id").toString()).put("name", it.optString("processing_days_display_label").ifBlank { if (a == b) "$a days" else "$a to $b days" } + if (it.optString("readiness_state") == "made_to_order") ", made to order" else "") }
        val sections = try { rows(get("/shops/$id/sections")).map { JSONObject().put("id", it.optLong("shop_section_id").toString()).put("name", it.optString("title")) } } catch (e: EtsyError) { if (e.signIn) throw e; emptyList() }      // nice to have: no answer here must not stop the rest
        return JSONObject().put("sections", JSONArray(sections)).put("shop", shopName).put("currency", currency).put("ship", JSONArray(ship)).put("ready", JSONArray(ready))
    }

    /** Etsy's number for the kind of piece, looked up by name once and remembered. */
    private fun kind(k: String): Long {
        val seen = try { JSONObject(vault["kinds"] ?: "{}") } catch (e: Exception) { JSONObject() }
        if (seen.has(k)) return seen.getLong(k)
        val all = mutableListOf<Triple<String, Long, String>>()
        fun walk(n: JSONObject, path: String) { val p = path + "/" + n.optString("name"); all.add(Triple(n.optString("name"), n.optLong("id"), p)); val c = n.optJSONArray("children") ?: return; for (i in 0 until c.length()) walk(c.getJSONObject(i), p) }
        rows(get("/seller-taxonomy/nodes")).forEach { walk(it, "") }
        val id = (WORDS[k] ?: WORDS["pendant"]!!).firstNotNullOfOrNull { w -> all.filter { it.first.equals(w, true) }.let { f -> f.firstOrNull { it.third.startsWith("/Jewelry", true) } ?: f.firstOrNull() } }?.second
            ?: all.firstOrNull { it.first.equals("Jewelry", true) }?.second ?: throw EtsyError("Etsy's list of categories has no match for this piece")
        vault["kinds"] = seen.put(k, id).toString(); return id
    }

    private fun create(o: JSONObject): JSONObject {
        val list = { k: String -> o.optJSONArray(k).let { a -> if (a == null) emptyList() else (0 until a.length()).map { a.getString(it) } } }
        val f = linkedMapOf("quantity" to o.getInt("quantity").toString(), "title" to o.getString("title"), "description" to o.getString("description"), "price" to o.getString("price"),
            "who_made" to "i_did", "taxonomy_id" to kind(o.optString("kind", "pendant")).toString(), "shipping_profile_id" to num(o.getString("ship")), "is_supply" to "false", "type" to "physical", "should_auto_renew" to "false")
        o.optString("ready").takeIf { it.isNotEmpty() && it != "0" }?.let { f["readiness_state_id"] = num(it) }
        o.optString("section").takeIf { it.isNotEmpty() && it != "0" }?.let { f["shop_section_id"] = num(it) }
        o.optJSONObject("size")?.let { z ->                                     // grams and centimetres; Etsy refuses a calculated shipping profile without them
            val n = { k: String -> z.optDouble(k, 0.0).takeIf { it > 0 && it < 100_000 }?.let { java.math.BigDecimal.valueOf(it).stripTrailingZeros().toPlainString() } }; val g = n("g"); val l = n("l"); val w = n("w"); val h = n("h")
            if (g != null && l != null && w != null && h != null) f.putAll(mapOf("item_weight" to g, "item_weight_unit" to "g", "item_length" to l, "item_width" to w, "item_height" to h, "item_dimensions_unit" to "cm"))
        }
        list("tags").takeIf { it.isNotEmpty() }?.let { f["tags"] = it.joinToString(",") }; list("materials").takeIf { it.isNotEmpty() }?.let { f["materials"] = it.joinToString(",") }
        val y = java.time.Instant.ofEpochMilli(now()).atZone(java.time.ZoneOffset.UTC).year
        var last: EtsyError? = null
        for (w in listOf("2020_$y", "2020_${y - 1}", "made_to_order")) {        // Etsy renames "2020 to now" each year
            f["when_made"] = w
            try { return JSONObject().put("id", send("POST", "/v3/application/shops/${shop()}/listings", form(f).toByteArray(), "application/x-www-form-urlencoded", true).getLong("listing_id").toString()) }
            catch (e: EtsyError) { if (e.status == 400 && e.why.contains("when_made")) last = e else throw e }
        }
        throw last!!
    }

    private fun image(id: String, rank: Int, name: String, data: ByteArray): JSONObject {
        val b = "----mould" + random(12); val out = ByteArrayOutputStream(data.size + 600); val nl = "\r\n"
        out.write("--$b${nl}Content-Disposition: form-data; name=\"rank\"$nl$nl$rank$nl--$b${nl}Content-Disposition: form-data; name=\"image\"; filename=\"${name.replace(Regex("[^A-Za-z0-9._-]"), "_")}\"${nl}Content-Type: image/jpeg$nl$nl".toByteArray())
        out.write(data); out.write("$nl--$b--$nl".toByteArray())
        val r = send("POST", "/v3/application/shops/${shop()}/listings/${num(id)}/images", out.toByteArray(), "multipart/form-data; boundary=$b", true)
        return JSONObject().put("id", r.optLong("listing_image_id").toString())
    }
}
