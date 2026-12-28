package art.joshfry.mouldmaker

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import java.util.concurrent.Executors
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import org.json.JSONObject

/**
 * The phone's side of Etsy. The key and sign-in sit in their own file, locked with a key that never leaves this phone and left out of Android's backup.
 * The page can save them and ask for jobs, but nothing here ever hands them back to it.
 */
object Etsy {
    private const val NAME = "etsy_vault"
    private val line = Executors.newSingleThreadExecutor()          // one job at a time, in order
    private lateinit var api: EtsyApi

    private class Vault(ctx: Context) : EtsyVault {
        private val p = ctx.getSharedPreferences("etsy", Context.MODE_PRIVATE)
        private fun key(): SecretKey {
            val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
            (ks.getKey(NAME, null) as? SecretKey)?.let { return it }
            return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
                init(KeyGenParameterSpec.Builder(NAME, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build())
            }.generateKey()
        }
        @Synchronized override fun get(k: String): String? {
            val s = p.getString(k, null) ?: return null
            return try { val b = Base64.decode(s, Base64.NO_WRAP); val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, b, 0, 12)) }
                String(c.doFinal(b, 12, b.size - 12), Charsets.UTF_8) } catch (e: Exception) { p.edit().remove(k).commit(); null }      // locked by another phone or a lost key: ask again
        }
        @Synchronized override fun set(k: String, v: String?) {
            if (v == null) { p.edit().remove(k).commit(); return }
            val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key()) }
            p.edit().putString(k, Base64.encodeToString(c.iv + c.doFinal(v.toByteArray()), Base64.NO_WRAP)).commit()
        }
    }

    @Synchronized private fun api(ctx: Context): EtsyApi {
        if (!::api.isInitialized) api = if (BuildConfig.ETSY_BASE.isEmpty()) EtsyApi(Vault(ctx.applicationContext)) else EtsyApi(Vault(ctx.applicationContext), BuildConfig.ETSY_BASE, BuildConfig.ETSY_BASE)
        return api
    }

    fun state(ctx: Context): String = api(ctx).let { JSONObject().put("keys", it.hasKeys).put("signed", it.signedIn).put("shop", it.shopName).put("currency", it.currency).toString() }
    fun keys(ctx: Context, key: String, secret: String): String = try { api(ctx).keep(key.trim(), secret.trim()); "" } catch (e: Exception) { e.message ?: "Could not save the key" }
    fun forget(ctx: Context) = api(ctx).forget()
    fun signIn(act: MainActivity): String = try { val u = api(act).signInUrl(); browse(act, u) } catch (e: Exception) { e.message ?: "Could not open Etsy" }
    private fun browse(act: MainActivity, u: String): String = try { act.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(u)).addCategory(Intent.CATEGORY_BROWSABLE)); "" } catch (e: Exception) { "No web browser found on this phone" }
    /** Opens Etsy's own site only. */
    fun open(act: MainActivity, url: String): String = if (Uri.parse(url).let { it.scheme == "https" && it.host == "www.etsy.com" }) browse(act, url) else "Not an Etsy page"

    fun call(act: MainActivity, id: String, op: String, json: String, b64: String) = line.execute {
        val back = { ok: Boolean, t: JSONObject -> act.js("window.__etsy&&window.__etsy(${JSONObject.quote(id)},$ok,${JSONObject.quote(t.toString())})") }
        try { back(true, api(act).call(op, JSONObject(json), if (b64.isEmpty()) null else Base64.decode(b64, Base64.DEFAULT))) }
        catch (e: EtsyError) { back(false, JSONObject().put("error", e.why).put("status", e.status).put("sure", e.sure).put("signIn", e.signIn)) }
        catch (e: Exception) { back(false, JSONObject().put("error", "Something went wrong: ${e.message}").put("sure", false)) }
    }

    /** mouldmaker://etsy?code=…&state=… from the return page. */
    fun returned(act: MainActivity, u: Uri, ready: (String) -> Unit) = line.execute {
        val r = try { api(act).signInDone(u.getQueryParameter("code"), u.getQueryParameter("state"), u.getQueryParameter("error")); true to "" } catch (e: Exception) { false to (e.message ?: "Etsy sign-in did not finish") }
        ready("window.__etsyIn&&window.__etsyIn(${r.first},${JSONObject.quote(r.second)})")
    }
}
