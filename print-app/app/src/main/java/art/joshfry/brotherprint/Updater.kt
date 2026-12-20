package art.joshfry.brotherprint

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.widget.Toast
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * In-app updates. Each push to main (print-app/) refreshes the release tagged "brother-print" in the public repo
 * joshfryart/press-moulds with version.json ({"code": N, "version": "1.N"}) and brother-print.apk.
 * That release is never marked latest, so Mould Maker's own updates are not touched.
 * On open the app reads version.json; if it is newer it offers the update, downloads the APK and opens the installer.
 * Android only installs it over this app when both are signed with the same key, so the app's data stays.
 */
object Updater {
    private const val BASE = "https://github.com/joshfryart/press-moulds/releases/download/brother-print/"

    private fun installedCode(a: Activity): Long {
        val pi = a.packageManager.getPackageInfo(a.packageName, 0)
        return if (Build.VERSION.SDK_INT >= 28) pi.longVersionCode else @Suppress("DEPRECATION") pi.versionCode.toLong()
    }

    private fun open(url: String): HttpURLConnection {
        var u = URL(url)
        repeat(5) {                                  // follow GitHub's redirects, https only
            val c = u.openConnection() as HttpURLConnection
            c.instanceFollowRedirects = false; c.connectTimeout = 10_000; c.readTimeout = 30_000
            c.setRequestProperty("User-Agent", "BrotherPrint")
            val code = c.responseCode
            if (code in 300..399) {
                val next = URL(u, c.getHeaderField("Location") ?: throw Exception("no redirect"))
                c.disconnect(); require(next.protocol == "https") { "not https" }; u = next
            } else { if (code != 200) { c.disconnect(); throw Exception("HTTP $code") }; return c }
        }
        throw Exception("too many redirects")
    }

    fun checkSoon(a: Activity) = Thread {
        runCatching {
            val o = open(BASE + "version.json").let { c -> c.inputStream.use { JSONObject(it.readBytes().decodeToString()) }.also { c.disconnect() } }
            val code = o.optLong("code"); val name = o.optString("version")
            if (code > installedCode(a)) a.runOnUiThread { offer(a, name) }
        }                                            // offline or no release yet: say nothing
    }.start()

    private fun offer(a: Activity, name: String) {
        if (a.isFinishing) return
        AlertDialog.Builder(a)
            .setTitle("Update to $name?")
            .setMessage("A newer Brother Print is ready. Your settings stay.")
            .setPositiveButton("Update") { _, _ -> download(a, name) }
            .setNegativeButton("Later", null)
            .show()
    }

    private fun download(a: Activity, name: String) {
        Toast.makeText(a, "Downloading $name…", Toast.LENGTH_SHORT).show()
        Thread {
            val f = File(File(a.cacheDir, "update").apply { mkdirs() }, "brother-print.apk")
            val ok = runCatching {
                val c = open(BASE + "brother-print.apk")
                c.inputStream.use { i -> f.outputStream().use { i.copyTo(it) } }; c.disconnect()
                // a real APK is a zip of a few hundred kB or more; anything else is an error page
                f.length() > 200_000L && f.inputStream().use { it.read() == 'P'.code && it.read() == 'K'.code }
            }.getOrDefault(false)
            a.runOnUiThread {
                if (!ok) { f.delete(); Toast.makeText(a, "Could not download the update. Try again later.", Toast.LENGTH_LONG).show() }
                else install(a, f)
            }
        }.start()
    }

    private var waiting: File? = null

    /** Back from the "install unknown apps" setting: carry on with the downloaded update. */
    fun onResume(a: Activity) {
        val f = waiting ?: return
        if (Build.VERSION.SDK_INT >= 26 && !a.packageManager.canRequestPackageInstalls()) return
        waiting = null; if (f.exists()) install(a, f)
    }

    private fun install(a: Activity, f: File) {
        if (Build.VERSION.SDK_INT >= 26 && !a.packageManager.canRequestPackageInstalls()) {
            waiting = f
            Toast.makeText(a, "Allow Brother Print to install updates, then come back.", Toast.LENGTH_LONG).show()
            a.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.packageName)))
            return
        }
        val uri = FileProvider.getUriForFile(a, "${a.packageName}.files", f)
        a.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}
