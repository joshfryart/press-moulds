package art.joshfry.mouldmaker

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ClipData
import android.content.ContentUris
import android.content.ContentValues
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.MimeTypeMap
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.view.WindowCompat
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream
import org.json.JSONObject

/**
 * Mould Maker: formula -> v5b hand press parts (insert, bottom half, post) as STL for the Mars 5.
 * The whole tool is one offline page in assets/mould (built from mould-src); files leave through MouldBridge.
 */
class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private var pending: ValueCallback<Array<Uri>>? = null
    private var photo: File? = null

    // Bake timer: ask once to show notifications (Android 13+), so the alarm can ring when the app is closed
    private val notifAsk = registerForActivityResult(ActivityResultContracts.RequestPermission()) { }
    fun askNotify() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED)
            runOnUiThread { try { notifAsk.launch(android.Manifest.permission.POST_NOTIFICATIONS) } catch (e: Exception) { } }
    }

    // File picker for "Restore from a backup"; for a mould photo it also offers the camera
    private val pick = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        val cb = pending; pending = null
        val shot = photo?.takeIf { it.length() > 0 }?.let { FileProvider.getUriForFile(this, "$packageName.files", it) }
        val many = r.data?.clipData?.let { c -> (0 until c.itemCount).mapNotNull { c.getItemAt(it).uri } } ?: emptyList()
        val uris = if (r.resultCode != Activity.RESULT_OK) emptyList() else many.ifEmpty { listOfNotNull(r.data?.data ?: shot) }
        val gallery = photoPick && uris.isNotEmpty() && uris != listOf(shot)
        if (!gallery) { cb?.onReceiveValue(if (uris.isNotEmpty()) uris.toTypedArray() else null); return@registerForActivityResult }
        Thread { val own = uris.map { ownCopy(it) }; runOnUiThread { cb?.onReceiveValue(own.toTypedArray()) } }.start()
    }
    private var photoPick = false

    // The page often fails to read a photo straight from the gallery ("could not be read"), so it gets the app's own copy
    private fun ownCopy(u: Uri): Uri = try {
        val dir = File(cacheDir, "camera").apply { mkdirs() }
        val f = File.createTempFile("pick-", ".jpg", dir)
        contentResolver.openInputStream(u)!!.use { i -> f.outputStream().use { o -> i.copyTo(o) } }
        FileProvider.getUriForFile(this, "$packageName.files", f)
    } catch (e: Exception) { u }

    private fun chooser(image: Boolean, several: Boolean, camera: Boolean): Intent {
        val get = Intent(Intent.ACTION_GET_CONTENT).apply { addCategory(Intent.CATEGORY_OPENABLE); type = if (image) "image/*" else "*/*"; if (several) putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true) }
        val c = Intent.createChooser(get, if (image) "Photo of the pendant" else "Pick a file")
        photo = null; photoPick = image
        File(cacheDir, "camera").listFiles()?.forEach { if (it.lastModified() < System.currentTimeMillis() - 10 * 60 * 1000) it.delete() }
        if (image && (camera || !several)) {        // picking several goes straight to the gallery: the page has its own Camera button
            val dir = File(cacheDir, "camera").apply { mkdirs() }
            val f = File(dir, "photo-${System.currentTimeMillis()}.jpg")      // its own name, so a photo still being read is never written over
            val u = FileProvider.getUriForFile(this, "$packageName.files", f)
            val cam = Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                putExtra(MediaStore.EXTRA_OUTPUT, u); clipData = ClipData.newRawUri("", u)
                addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            if (cam.resolveActivity(packageManager) != null) { photo = f; if (camera) return cam; c.putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(cam)) }
        }
        return c
    }

    @SuppressLint("SetJavaScriptEnabled", "JavascriptInterface")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this).apply {
            setBackgroundColor(if (isNight()) Color.rgb(0x0F, 0x18, 0x13) else Color.rgb(0xF3, 0xEE, 0xE5))
            settings.javaScriptEnabled = true
            settings.textZoom = (resources.configuration.fontScale * 100).toInt().coerceIn(85, 200)   // follow the phone's font size
            settings.domStorageEnabled = true
            webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView?, url: String?) { loaded = true; late?.let { js(it) }; late = null }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(view: WebView?, cb: ValueCallback<Array<Uri>>?, params: FileChooserParams?): Boolean {
                    pending?.onReceiveValue(null); pending = cb
                    val image = params?.acceptTypes?.any { it.startsWith("image") } == true
                    return try { pick.launch(chooser(image, params?.mode == FileChooserParams.MODE_OPEN_MULTIPLE, params?.isCaptureEnabled == true)); true } catch (e: Exception) { pending = null; false }
                }
            }
            addJavascriptInterface(MouldBridge(this@MainActivity), "MouldApp")
        }
        web.loadUrl("file:///android_asset/mould/index.html")   // the page keeps its own state in localStorage
        setContentView(web)
        setBars(isNight())
        // Back: the page closes the market screen or steps back to Design first; only then the app closes.
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                web.evaluateJavascript("window.MouldBack ? MouldBack() : false") { r ->
                    if (r != "true") { isEnabled = false; onBackPressedDispatcher.onBackPressed(); isEnabled = true }
                }
            }
        })
        Updater.checkSoon(this)
        if (savedInstanceState == null) etsyBack(intent)
    }

    // Etsy's sign-in page sends the browser back here; the page may still be loading when the app was closed meanwhile
    private var loaded = false
    private var late: String? = null
    private fun etsyBack(i: Intent?) {
        val u = i?.data?.takeIf { i.action == Intent.ACTION_VIEW && it.scheme == "mouldmaker" && it.host == "etsy" } ?: return
        i.data = null
        Etsy.returned(this, u) { code -> runOnUiThread { if (loaded) js(code) else late = code } }
    }
    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); setIntent(intent); etsyBack(intent) }

    /** Runs a line of page script on the UI thread (used by background uploads to report back). */
    fun js(code: String) = runOnUiThread { if (::web.isInitialized) web.evaluateJavascript(code, null) }

    fun isNight(): Boolean = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES

    /** Status and navigation bars match the page's look (light or dark). */
    fun setBars(dark: Boolean) {
        val c = if (dark) Color.rgb(0x0F, 0x18, 0x13) else Color.rgb(0xF3, 0xEE, 0xE5)
        val nav = if (dark) Color.rgb(0x1F, 0x2E, 0x25) else Color.rgb(0xEC, 0xE5, 0xD8)
        @Suppress("DEPRECATION") run { window.statusBarColor = c; window.navigationBarColor = nav }
        WindowCompat.getInsetsController(window, window.decorView).apply { isAppearanceLightStatusBars = !dark; isAppearanceLightNavigationBars = !dark }
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        web.evaluateJavascript("window.MouldLook && MouldLook()", null)
    }

    override fun onPause() { super.onPause(); web.onPause() }
    override fun onResume() { super.onResume(); web.onResume(); Updater.onResume(this) }
    override fun onDestroy() { web.destroy(); super.onDestroy() }
}

/** Files come in as base64 chunks; save() copies them to Downloads/Mould Maker, share() opens the share sheet. */
class MouldBridge(private val act: MainActivity) {
    @JavascriptInterface fun isNight(): Boolean = act.isNight()
    /** Bake timer alarm at epoch ms; returns "exact" or "close". */
    @JavascriptInterface fun bakeAlarm(at: Double, text: String): String { act.askNotify(); return BakeAlarm.set(act, at.toLong(), text) }
    // Portraits: one-time download of the depth model and its runtime (checked by SHA-256), read back in chunks; face finding on the phone
    @JavascriptInterface fun modelStatus(url: String, sha: String): String = Models.status(act, url, sha)
    @JavascriptInterface fun modelChunk(sha: String, off: Double, len: Int): String = Models.chunk(act, sha, off.toLong(), len)
    @JavascriptInterface fun faces(b64jpeg: String): String = Models.faces(b64jpeg)
    @JavascriptInterface fun bakeCancel() { BakeAlarm.cancel(act) }
    @JavascriptInterface fun setBars(dark: Boolean) { act.runOnUiThread { act.setBars(dark) } }

    // Etsy: see Etsy.kt. Keys go in and never come back out
    @JavascriptInterface fun etsyState(): String = Etsy.state(act)
    @JavascriptInterface fun etsyKeys(key: String, secret: String): String = Etsy.keys(act, key, secret)
    @JavascriptInterface fun etsyForget() = Etsy.forget(act)
    @JavascriptInterface fun etsySignIn(): String = Etsy.signIn(act)
    @JavascriptInterface fun etsyCall(id: String, op: String, json: String, b64: String) = Etsy.call(act, id, op, json, b64)
    @JavascriptInterface fun openEtsy(url: String): String = Etsy.open(act, url)

    // Maps: tiles and searches, fetched here because a page opened from the app's own files may not
    private val maps by lazy { MapGet(File(act.cacheDir, "maps")) }; private val mapLine = java.util.concurrent.Executors.newFixedThreadPool(4)
    @JavascriptInterface fun mapGet(id: String, url: String) { mapLine.execute { val r = maps.get(url); act.js("window.MouldMaps&&window.MouldMaps.got(${JSONObject.quote(id)},${r.status},\"${Base64.encodeToString(r.body, Base64.NO_WRAP)}\")") } }
    @JavascriptInterface fun mapCredit() { try { act.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.openstreetmap.org/copyright")).addCategory(Intent.CATEGORY_BROWSABLE)) } catch (e: Exception) { } }

    private val root = File(act.cacheDir, "mould")
    private var dir = root
    private val files = mutableListOf<Pair<File, String>>()
    private var out: FileOutputStream? = null

    /** Each batch gets its own folder, so a backup written in the background never removes files a share is still reading. */
    @JavascriptInterface fun reset() {
        out?.close(); out = null; files.clear()
        val old = System.currentTimeMillis() - 30 * 60 * 1000
        root.listFiles()?.forEach { if (it.isFile || it.lastModified() < old) it.deleteRecursively() }
        dir = File(root, System.nanoTime().toString()).apply { mkdirs() }
    }

    @JavascriptInterface fun begin(name: String, mime: String) {
        out?.close()
        val f = File(dir, name.replace(Regex("[^A-Za-z0-9._-]"), "_"))
        files.add(f to mime); out = FileOutputStream(f)
    }

    @JavascriptInterface fun chunk(b64: String) { out?.write(Base64.decode(b64, Base64.DEFAULT)) }

    @JavascriptInterface fun end() { out?.close(); out = null }

    @JavascriptInterface fun save(): String = put("", false)
    /** Photos of the pieces: a full copy of each in Downloads/Mould Maker/Photos, or on request in the phone's gallery. */
    @JavascriptInterface fun savePhotos(): String = put("/Photos", false)
    @JavascriptInterface fun saveGallery(): String = put("", true)

    private fun put(sub: String, gallery: Boolean): String = try {
        val what = if (gallery) (if (files.size == 1) "1 photo" else "${files.size} photos") else "${files.size} files"
        if (Build.VERSION.SDK_INT >= 29) {
            val cr = act.contentResolver
            for ((f, mime) in files) {
                val v = ContentValues().apply {
                    put(MediaStore.MediaColumns.DISPLAY_NAME, f.name)
                    put(MediaStore.MediaColumns.MIME_TYPE, mimeFor(f.name, mime))
                    put(MediaStore.MediaColumns.RELATIVE_PATH, (if (gallery) Environment.DIRECTORY_PICTURES else Environment.DIRECTORY_DOWNLOADS) + "/Mould Maker" + sub)
                }
                val uri: Uri = cr.insert(if (gallery) MediaStore.Images.Media.EXTERNAL_CONTENT_URI else MediaStore.Downloads.EXTERNAL_CONTENT_URI, v) ?: error("no space")
                cr.openOutputStream(uri)!!.use { o -> f.inputStream().use { it.copyTo(o) } }
            }
            if (gallery) "Saved $what to your gallery, in Mould Maker" else "Saved $what to Downloads › Mould Maker"
        } else {
            val d = File(act.getExternalFilesDir(if (gallery) Environment.DIRECTORY_PICTURES else Environment.DIRECTORY_DOWNLOADS), "Mould Maker$sub").apply { mkdirs() }
            for ((f, _) in files) f.copyTo(File(d, f.name), overwrite = true)
            "Saved $what to ${d.absolutePath}"
        }
    } catch (e: Exception) { "Could not save: ${e.message}" }

    /**
     * Automatic backup: Downloads/Mould Maker/Backups, the same day's file is rewritten, only the newest 14 auto files are kept.
     * Files there stay when the app is uninstalled, so a backup can be restored after a reinstall.
     */
    @JavascriptInterface fun saveBackup(): String = try {
        val keep = 14
        val auto = { n: String -> n.startsWith("mould-maker-auto-") }
        val base = { n: String -> n.replace(Regex(" \\(\\d+\\)(?=\\.[^.]*$)"), "") }
        if (Build.VERSION.SDK_INT >= 29) {
            val cr = act.contentResolver
            val col = MediaStore.Downloads.EXTERNAL_CONTENT_URI
            val rel = Environment.DIRECTORY_DOWNLOADS + "/Mould Maker/Backups/"
            val mine = mutableListOf<Pair<String, Uri>>()       // our own files there (other apps' files are not listed)
            cr.query(col, arrayOf(MediaStore.Downloads._ID, MediaStore.Downloads.DISPLAY_NAME),
                "${MediaStore.Downloads.RELATIVE_PATH}=?", arrayOf(rel), null)?.use { c ->
                while (c.moveToNext()) mine.add(c.getString(1) to ContentUris.withAppendedId(col, c.getLong(0)))
            }
            for ((f, mime) in files) {
                val uri = mine.firstOrNull { base(it.first) == f.name }?.second ?: run {
                    val v = ContentValues().apply {
                        put(MediaStore.Downloads.DISPLAY_NAME, f.name)
                        put(MediaStore.Downloads.MIME_TYPE, mimeFor(f.name, mime))
                        put(MediaStore.Downloads.RELATIVE_PATH, rel)
                    }
                    (cr.insert(col, v) ?: error("no space")).also { mine.add(f.name to it) }
                }
                cr.openOutputStream(uri, "wt")!!.use { o -> f.inputStream().use { it.copyTo(o) } }
            }
            mine.filter { auto(it.first) }.sortedBy { base(it.first) }.dropLast(keep).forEach { runCatching { cr.delete(it.second, null, null) } }
        } else {
            val d = File(act.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "Mould Maker/Backups").apply { mkdirs() }
            for ((f, _) in files) f.copyTo(File(d, f.name), overwrite = true)
            (d.listFiles() ?: arrayOf()).filter { auto(it.name) }.sortedBy { it.name }.dropLast(keep).forEach { it.delete() }
        }
        "Backed up ${files.size} file to Downloads › Mould Maker › Backups"
    } catch (e: Exception) { "Could not back up: ${e.message}" }

    /**
     * Downloads renames a file to match the type it is given (an .stl saved as octet-stream became .bin).
     * Use whatever type this phone links to the file's own extension, so the name is kept as is.
     */
    private fun mimeFor(name: String, fallback: String): String =
        MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substringAfterLast('.', "").lowercase())
            ?: if (fallback == "model/stl") "application/octet-stream" else fallback

    /** Zips the staged files and puts them on the repo's "Mould Maker prints" pre-release, in the background. Reports via window.__ghAssetStep / __ghAssetDone(id, "ok:<link>" | "err:<why>"). */
    @JavascriptInterface fun ghAsset(repo: String, token: String, zipName: String, id: String) {
        val list = files.map { it.first }
        val zip = File(dir, zipName.replace(Regex("[^A-Za-z0-9._-]"), "_"))
        val cb = { fn: String, v: String -> act.js("window.$fn&&window.$fn(${JSONObject.quote(id)},${JSONObject.quote(v)})") }
        Thread {
            val r = try { "ok:" + GhRelease.upload(repo, token, zip.name, list, zip) { cb("__ghAssetStep", it) } }
                    catch (e: Exception) { "err:" + (e.message ?: "upload failed") }
            cb("__ghAssetDone", r)
        }.start()
    }

    @JavascriptInterface fun share(): String {
        if (files.isEmpty()) return "Nothing to share"
        val uris = ArrayList(files.map { FileProvider.getUriForFile(act, act.packageName + ".files", it.first) })
        val i = Intent(Intent.ACTION_SEND_MULTIPLE).apply {
            type = "*/*"
            putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        act.runOnUiThread { act.startActivity(Intent.createChooser(i, "Send mould files")) }
        return ""
    }
}
