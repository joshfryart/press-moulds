package art.joshfry.mouldmaker

import android.annotation.SuppressLint
import android.content.ContentValues
import android.content.Intent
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
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream

/**
 * Mould Maker: formula -> v5b hand press parts (insert, bottom half, post) as STL for the Mars 5.
 * The whole tool is one offline page in assets/mould (built from mould-src); files leave through MouldBridge.
 */
class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private var pending: ValueCallback<Array<Uri>>? = null

    // "Restore from a backup" opens the phone's file picker
    private val pick = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        pending?.onReceiveValue(if (uri != null) arrayOf(uri) else null); pending = null
    }

    @SuppressLint("SetJavaScriptEnabled", "JavascriptInterface")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this).apply {
            setBackgroundColor(Color.rgb(0x0F, 0x2A, 0x1C))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            webViewClient = WebViewClient()
            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(view: WebView?, cb: ValueCallback<Array<Uri>>?, params: FileChooserParams?): Boolean {
                    pending?.onReceiveValue(null); pending = cb
                    return try { pick.launch("*/*"); true } catch (e: Exception) { pending = null; false }
                }
            }
            addJavascriptInterface(MouldBridge(this@MainActivity), "MouldApp")
        }
        web.loadUrl("file:///android_asset/mould/index.html")   // the page keeps its own state in localStorage
        setContentView(web)
        Updater.checkSoon(this)
    }

    override fun onPause() { super.onPause(); web.onPause() }
    override fun onResume() { super.onResume(); web.onResume(); Updater.onResume(this) }
    override fun onDestroy() { web.destroy(); super.onDestroy() }
}

/** Files come in as base64 chunks; save() copies them to Downloads/Mould Maker, share() opens the share sheet. */
class MouldBridge(private val act: ComponentActivity) {
    private val dir = File(act.cacheDir, "mould")
    private val files = mutableListOf<Pair<File, String>>()
    private var out: FileOutputStream? = null

    @JavascriptInterface fun reset() {
        out?.close(); out = null; files.clear()
        dir.deleteRecursively(); dir.mkdirs()
    }

    @JavascriptInterface fun begin(name: String, mime: String) {
        out?.close()
        val f = File(dir, name.replace(Regex("[^A-Za-z0-9._-]"), "_"))
        files.add(f to mime); out = FileOutputStream(f)
    }

    @JavascriptInterface fun chunk(b64: String) { out?.write(Base64.decode(b64, Base64.DEFAULT)) }

    @JavascriptInterface fun end() { out?.close(); out = null }

    @JavascriptInterface fun save(): String = try {
        if (Build.VERSION.SDK_INT >= 29) {
            val cr = act.contentResolver
            for ((f, mime) in files) {
                val v = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, f.name)
                    put(MediaStore.Downloads.MIME_TYPE, mimeFor(f.name, mime))
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Mould Maker")
                }
                val uri: Uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v) ?: error("no space")
                cr.openOutputStream(uri)!!.use { o -> f.inputStream().use { it.copyTo(o) } }
            }
            "Saved ${files.size} files to Downloads › Mould Maker"
        } else {
            val d = File(act.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "Mould Maker").apply { mkdirs() }
            for ((f, _) in files) f.copyTo(File(d, f.name), overwrite = true)
            "Saved ${files.size} files to ${d.absolutePath}"
        }
    } catch (e: Exception) { "Could not save: ${e.message}" }

    /**
     * Downloads renames a file to match the type it is given (an .stl saved as octet-stream became .bin).
     * Use whatever type this phone links to the file's own extension, so the name is kept as is.
     */
    private fun mimeFor(name: String, fallback: String): String =
        MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substringAfterLast('.', "").lowercase())
            ?: if (fallback == "model/stl") "application/octet-stream" else fallback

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
