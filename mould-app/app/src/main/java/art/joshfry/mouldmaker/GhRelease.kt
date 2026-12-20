package art.joshfry.mouldmaker

import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

/**
 * Big print files (a plate STL is 40-140 MB) are too big for GitHub's file API, so they go zipped onto one
 * pre-release called "Mould Maker prints" (tag "prints") in his repo. A pre-release is never "latest",
 * so the app's own updates (releases/latest) are not touched. Upload goes straight to uploads.github.com.
 */
object GhRelease {
    private const val TAG = "prints"
    private class Http(val code: Int, val body: String)

    private fun open(url: String, token: String, method: String): HttpURLConnection =
        (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = method; connectTimeout = 20000; readTimeout = 120000
            setRequestProperty("Authorization", "Bearer $token")
            setRequestProperty("Accept", "application/vnd.github+json")
            setRequestProperty("X-GitHub-Api-Version", "2022-11-28")
        }

    private fun read(c: HttpURLConnection): Http {
        val code = try { c.responseCode } catch (e: IOException) { throw IOException("Could not reach GitHub. Check the internet and try again.") }
        val s = try { (if (code < 400) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() } ?: "" } catch (e: IOException) { "" }
        c.disconnect(); return Http(code, s)
    }

    private fun call(url: String, token: String, method: String, json: String? = null): Http {
        val c = open(url, token, method)
        try {
            if (json != null) {
                val b = json.toByteArray()
                c.doOutput = true; c.setRequestProperty("Content-Type", "application/json"); c.setFixedLengthStreamingMode(b.size)
                c.outputStream.use { it.write(b) }
            }
        } catch (e: IOException) { throw IOException("Could not reach GitHub. Check the internet and try again.") }
        return read(c)
    }

    private fun why(h: Http): String {
        val m = runCatching { JSONObject(h.body).optString("message") }.getOrDefault("")
        return when (h.code) {
            401 -> "GitHub said the token is wrong or expired. Make a new one and paste it in GitHub settings."
            403 -> "GitHub said no. The token needs Contents: Read and write on this repo." + if (m.isNotEmpty()) " ($m)" else ""
            404 -> "GitHub could not find that repo. Check the name (owner/repo) and that the token covers it."
            else -> "GitHub error ${h.code}" + if (m.isNotEmpty()) ": $m" else ""
        }
    }

    /** Zips the files into [zip], uploads it as [zipName] and returns its download link. */
    fun upload(repo: String, token: String, zipName: String, files: List<File>, zip: File, step: (String) -> Unit): String {
        try {
            step("Packing the big file…")
            ZipOutputStream(BufferedOutputStream(FileOutputStream(zip))).use { z ->
                for (f in files) { z.putNextEntry(ZipEntry(f.name)); f.inputStream().use { it.copyTo(z) }; z.closeEntry() }
            }
            val api = "https://api.github.com/repos/$repo"
            step("Finding the prints page on GitHub…")
            var r = call("$api/releases/tags/$TAG", token, "GET")
            if (r.code == 404) {
                val body = JSONObject().put("tag_name", TAG).put("name", "Mould Maker prints")
                    .put("body", "Big print files sent from the Mould Maker app. They are too big for the prints folder, so they are kept here as zips.")
                    .put("prerelease", true).put("make_latest", "false")
                r = call("$api/releases", token, "POST", body.toString())
            }
            if (r.code >= 300) throw IOException(why(r))
            val rel = JSONObject(r.body)
            val assets = rel.optJSONArray("assets") ?: JSONArray()
            for (i in 0 until assets.length()) {
                val a = assets.getJSONObject(i)
                if (a.optString("name") == zipName) call("$api/releases/assets/${a.getLong("id")}", token, "DELETE")
            }
            val total = zip.length(); val mb = maxOf(1L, Math.round(total / 1e6))
            val c = open("https://uploads.github.com/repos/$repo/releases/${rel.getLong("id")}/assets?name=" + URLEncoder.encode(zipName, "UTF-8"), token, "POST")
            c.readTimeout = 300000; c.doOutput = true
            c.setRequestProperty("Content-Type", "application/zip"); c.setFixedLengthStreamingMode(total)
            try {
                c.outputStream.use { o ->
                    zip.inputStream().use { i ->
                        val buf = ByteArray(64 * 1024); var sent = 0L; var shown = -1
                        while (true) {
                            val n = i.read(buf); if (n < 0) break
                            o.write(buf, 0, n); sent += n
                            val pct = (sent * 100 / total).toInt()
                            if (pct / 5 != shown / 5) { shown = pct; step("Uploading $mb MB… $pct%") }
                        }
                    }
                }
            } catch (e: IOException) { throw IOException("The upload stopped. Check the internet and try again.") }
            step("Saving on GitHub…")
            val u = read(c)
            if (u.code >= 300) throw IOException(why(u))
            return JSONObject(u.body).optString("browser_download_url")
        } finally { zip.delete() }
    }
}
