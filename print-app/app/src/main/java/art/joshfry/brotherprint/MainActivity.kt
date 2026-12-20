package art.joshfry.brotherprint

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.SharedPreferences
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.TextView
import art.joshfry.brotherprint.core.Ipp
import art.joshfry.brotherprint.core.Job
import art.joshfry.brotherprint.core.PageSource
import art.joshfry.brotherprint.core.PsWriter
import art.joshfry.brotherprint.core.PwgWriter
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedOutputStream
import java.io.File
import java.net.InetSocketAddress
import java.net.Socket
import java.util.Locale
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private lateinit var prefs: SharedPreferences
    private val worker = Executors.newSingleThreadExecutor()
    @Volatile private var busy = false

    private lateinit var ip: EditText
    private lateinit var method: Spinner
    private lateinit var fileLabel: TextView
    private lateinit var width: EditText
    private lateinit var height: EditText
    private lateinit var unit: Spinner
    private lateinit var turn: Spinner
    private lateinit var scale: Spinner
    private lateinit var nudgeX: EditText
    private lateinit var nudgeY: EditText
    private lateinit var tray: Spinner
    private lateinit var paper: Spinner
    private lateinit var pages: EditText
    private lateinit var copies: EditText
    private lateinit var threshold: EditText
    private lateinit var dpi: Spinner
    private lateinit var ippSource: EditText
    private lateinit var ippType: EditText
    private lateinit var preview: ImageView
    private lateinit var status: TextView
    private lateinit var printBtn: Button
    private lateinit var testBtn: Button
    private lateinit var advanced: LinearLayout
    private var lastUnit = "in"
    private var keepNumbers = false

    private val pdfFile by lazy { File(filesDir, "current.pdf") }

    private val methodKeys = listOf("ps", "ipp")
    private val unitKeys = listOf("in", "mm")
    private val turnKeys = listOf("auto", "0", "90", "180", "270")
    private val trayKeys = listOf("manual", "tray1", "auto")
    private val paperKeys = listOf("thick", "plain", "thicker")
    private val dpiKeys = listOf("600", "300")

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = getSharedPreferences("bp", MODE_PRIVATE)
        buildUi()
        load()
        handleIntent(intent)
        refreshFile()
        Updater.checkSoon(this)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIntent(intent)
    }

    override fun onResume() {
        super.onResume()
        Updater.onResume(this)
    }

    override fun onPause() {
        super.onPause()
        save()
    }

    // ---------------- UI ----------------
    private val dp get() = resources.displayMetrics.density
    private fun px(v: Int) = (v * dp).toInt()

    private fun buildUi() {
        val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(px(18), px(22), px(18), px(40)) }
        fun add(v: View) = col.addView(v)
        add(TextView(this).apply { text = "Brother Print"; textSize = 26f; setTypeface(typeface, Typeface.BOLD); setTextColor(0xFF1D1B18.toInt()) })
        add(TextView(this).apply { text = "Prints a PDF on your Brother at any paper size."; textSize = 14f; setPadding(0, 0, 0, px(8)) })

        add(header("Printer"))
        ip = edit("Printer IP, like 192.168.1.23", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI)
        add(ip)
        add(row(button("Find printer") { findPrinter() }, button("Check printer") { checkPrinter() }))
        method = spinner(listOf("Send as PostScript (best)", "Send the AirPrint way"))
        add(label("How to send")); add(method)

        add(header("File"))
        fileLabel = TextView(this).apply { textSize = 15f; setPadding(0, px(4), 0, px(4)) }
        add(fileLabel)
        add(row(button("Pick PDF") { pickPdf() }))

        add(header("Paper size"))
        width = edit("4.5", InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL)
        height = edit("6.5", InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL)
        unit = spinner(listOf("in", "mm"))
        add(label("Width (side that goes into the slot first)  x  Length"))
        add(row(width, TextView(this).apply { text = " x "; textSize = 18f; gravity = Gravity.CENTER }, height, unit))
        add(row(button("Saved sizes") { pickPreset() }, button("Save this size") { savePreset() }))

        add(header("Layout"))
        turn = spinner(listOf("Turn: auto (match paper)", "Don't turn", "Turn 90°", "Turn 180°", "Turn 270°"))
        scale = spinner(listOf("Actual size (100%)", "Fit to paper"))
        add(turn); add(scale)
        nudgeX = edit("0", InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL or InputType.TYPE_NUMBER_FLAG_SIGNED)
        nudgeY = edit("0", InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL or InputType.TYPE_NUMBER_FLAG_SIGNED)
        add(label("Nudge in mm: right (+) / left (−),  down (+) / up (−)"))
        add(row(nudgeX, nudgeY))

        add(header("Print options"))
        tray = spinner(listOf("Manual feed slot", "Paper tray", "Printer picks"))
        paper = spinner(listOf("Thick paper", "Plain paper", "Thicker paper"))
        add(tray); add(paper)
        pages = edit("All pages (or like 1-3,5)", InputType.TYPE_CLASS_TEXT)
        copies = edit("1", InputType.TYPE_CLASS_NUMBER)
        add(label("Pages  /  Copies"))
        add(row(pages, copies))

        add(header("Preview"))
        preview = ImageView(this).apply {
            adjustViewBounds = true
            background = GradientDrawable().apply { setColor(Color.WHITE); setStroke(px(1), 0xFF8A8172.toInt()) }
            setPadding(px(1), px(1), px(1), px(1))
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, px(240)).apply { gravity = Gravity.CENTER_HORIZONTAL; topMargin = px(6) }
        }
        add(preview)
        add(row(button("Show preview") { showPreview(test = false) }, button("Preview test page") { showPreview(test = true) }))

        printBtn = bigButton("Print") { print(test = false) }
        testBtn = bigButton("Print test page") { print(test = true) }
        add(printBtn); add(testBtn)
        status = TextView(this).apply { textSize = 15f; setPadding(0, px(10), 0, px(10)); setTextIsSelectable(true) }
        add(status)

        val adv = CheckBox(this).apply { text = "Show advanced" }
        add(adv)
        advanced = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; visibility = View.GONE }
        adv.setOnCheckedChangeListener { _, on -> advanced.visibility = if (on) View.VISIBLE else View.GONE }
        threshold = edit("160", InputType.TYPE_CLASS_NUMBER)
        dpi = spinner(listOf("600 dpi", "300 dpi"))
        ippSource = edit("manual", InputType.TYPE_CLASS_TEXT)
        ippType = edit("stationery-heavyweight", InputType.TYPE_CLASS_TEXT)
        advanced.addView(label("Darkness cut-off 1-254 (higher = more prints black)")); advanced.addView(threshold)
        advanced.addView(label("Resolution")); advanced.addView(dpi)
        advanced.addView(label("AirPrint tray word (Check printer fills this)")); advanced.addView(ippSource)
        advanced.addView(label("AirPrint paper word (Check printer fills this)")); advanced.addView(ippType)
        add(advanced)

        add(header("How to"))
        add(TextView(this).apply {
            textSize = 14f
            text = "1. Type the printer's IP or tap Find printer. On the printer: Menu > Network > WLAN > TCP/IP > IP Address.\n" +
                "2. Pick the PDF, or share it to Brother Print from another app.\n" +
                "3. Set the size. Width is the edge that goes into the slot first.\n" +
                "4. Print a test page on plain paper cut to size first. Fix the Nudge if the box is off.\n" +
                "5. Manual slot: one sheet at a time, short edge first, printing side up. The printer waits for each sheet."
        })

        setContentView(ScrollView(this).apply { addView(col); isFillViewport = true })
    }

    private fun header(t: String) = TextView(this).apply {
        text = t; textSize = 17f; setTypeface(typeface, Typeface.BOLD); setTextColor(0xFF0F2A1C.toInt()); setPadding(0, px(16), 0, px(2))
    }

    private fun label(t: String) = TextView(this).apply { text = t; textSize = 13f; setPadding(0, px(6), 0, 0) }

    private fun edit(hintText: String, type: Int) = EditText(this).apply {
        hint = hintText; inputType = type; setSingleLine(); textSize = 17f
    }

    private fun spinner(items: List<String>) = Spinner(this).apply {
        adapter = ArrayAdapter(this@MainActivity, android.R.layout.simple_spinner_dropdown_item, items)
    }

    private fun button(t: String, f: () -> Unit) = Button(this).apply { text = t; isAllCaps = false; setOnClickListener { f() } }

    private fun bigButton(t: String, f: () -> Unit) = Button(this).apply {
        text = t; isAllCaps = false; textSize = 19f; setTextColor(Color.WHITE)
        background = GradientDrawable().apply { setColor(0xFF0F2A1C.toInt()); cornerRadius = px(10).toFloat() }
        layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, px(56)).apply { topMargin = px(12) }
        setOnClickListener { f() }
    }

    private fun row(vararg vs: View) = LinearLayout(this).apply {
        orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
        for (v in vs) {
            val weight = if (v is TextView && v !is Button && v !is EditText) 0f else 1f
            addView(v, LinearLayout.LayoutParams(if (weight == 0f) ViewGroup.LayoutParams.WRAP_CONTENT else 0, ViewGroup.LayoutParams.WRAP_CONTENT, weight))
        }
    }

    private fun say(t: String) = runOnUiThread { status.text = t }

    private fun setBusy(b: Boolean) = runOnUiThread {
        busy = b; printBtn.isEnabled = !b; testBtn.isEnabled = !b
        printBtn.alpha = if (b) 0.5f else 1f; testBtn.alpha = if (b) 0.5f else 1f
    }

    // ---------------- settings ----------------
    private fun Spinner.key(keys: List<String>) = keys.getOrElse(selectedItemPosition) { keys[0] }
    private fun Spinner.pick(keys: List<String>, k: String?) = setSelection(maxOf(0, keys.indexOf(k)))

    private fun load() {
        ip.setText(prefs.getString("ip", ""))
        method.pick(methodKeys, prefs.getString("method", "ps"))
        width.setText(prefs.getString("w", "4.5"))
        height.setText(prefs.getString("h", "6.5"))
        unit.pick(unitKeys, prefs.getString("unit", "in"))
        turn.pick(turnKeys, prefs.getString("turn", "auto"))
        scale.setSelection(if (prefs.getBoolean("fit", false)) 1 else 0)
        nudgeX.setText(prefs.getString("nx", "0"))
        nudgeY.setText(prefs.getString("ny", "0"))
        tray.pick(trayKeys, prefs.getString("tray", "manual"))
        paper.pick(paperKeys, prefs.getString("paper", "thick"))
        pages.setText(prefs.getString("pages", ""))
        copies.setText(prefs.getString("copies", "1"))
        threshold.setText(prefs.getString("thr", "160"))
        dpi.pick(dpiKeys, prefs.getString("dpi", "600"))
        ippSource.setText(prefs.getString("ippSource", "manual"))
        ippType.setText(prefs.getString("ippType", "stationery-heavyweight"))
        lastUnit = unit.key(unitKeys)
        unit.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(p: AdapterView<*>?, v: View?, pos: Int, id: Long) {
                val now = unitKeys[pos]
                if (now != lastUnit && !keepNumbers) {   // convert the numbers so the size stays the same
                    val f = if (now == "mm") 25.4 else 1 / 25.4
                    width.text.toString().toDoubleOrNull()?.let { width.setText(fmt(it * f)) }
                    height.text.toString().toDoubleOrNull()?.let { height.setText(fmt(it * f)) }
                }
                lastUnit = now
                keepNumbers = false
            }
            override fun onNothingSelected(p: AdapterView<*>?) {}
        }
    }

    private fun save() {
        prefs.edit()
            .putString("ip", ip.text.toString().trim())
            .putString("method", method.key(methodKeys))
            .putString("w", width.text.toString()).putString("h", height.text.toString())
            .putString("unit", unit.key(unitKeys))
            .putString("turn", turn.key(turnKeys))
            .putBoolean("fit", scale.selectedItemPosition == 1)
            .putString("nx", nudgeX.text.toString()).putString("ny", nudgeY.text.toString())
            .putString("tray", tray.key(trayKeys)).putString("paper", paper.key(paperKeys))
            .putString("pages", pages.text.toString()).putString("copies", copies.text.toString())
            .putString("thr", threshold.text.toString()).putString("dpi", dpi.key(dpiKeys))
            .putString("ippSource", ippSource.text.toString().trim()).putString("ippType", ippType.text.toString().trim())
            .apply()
    }

    private fun fmt(v: Double): String {
        val s = String.format(Locale.US, "%.3f", v).trimEnd('0')
        return s.trimEnd('.')
    }

    /** Reads the boxes into a Job. Returns null and says why if a box is wrong. */
    private fun readJob(): Job? {
        val f = if (unit.key(unitKeys) == "mm") 72 / 25.4 else 72.0
        val w = width.text.toString().toDoubleOrNull()
        val h = height.text.toString().toDoubleOrNull()
        if (w == null || h == null || w <= 0 || h <= 0) { say("Type a width and a length."); return null }
        val wIn = w * f / 72; val hIn = h * f / 72
        if (wIn > 8.5 || hIn > 14 || wIn < 1 || hIn < 1) { say("That size is outside what the printer takes (up to 8.5 x 14 in)."); return null }
        return Job().apply {
            widthPt = w * f; heightPt = h * f
            dpi = this@MainActivity.dpi.key(dpiKeys).toInt()
            tray = this@MainActivity.tray.key(trayKeys)
            paper = this@MainActivity.paper.key(paperKeys)
            threshold = (this@MainActivity.threshold.text.toString().toIntOrNull() ?: 160).coerceIn(1, 254)
            ippSource = this@MainActivity.ippSource.text.toString().trim()
            ippType = this@MainActivity.ippType.text.toString().trim()
            name = prefs.getString("pdfName", "Brother Print") ?: "Brother Print"
        }
    }

    private fun placement() = Placement(
        turn = turn.key(turnKeys).let { if (it == "auto") -1 else it.toInt() },
        fit = scale.selectedItemPosition == 1,
        nudgeRightMm = nudgeX.text.toString().toDoubleOrNull() ?: 0.0,
        nudgeDownMm = nudgeY.text.toString().toDoubleOrNull() ?: 0.0,
    )

    // ---------------- presets ----------------
    private fun presets(): JSONArray {
        val s = prefs.getString("presets", null)
        if (s != null) runCatching { return JSONArray(s) }
        return JSONArray().apply {
            put(JSONObject().put("name", "Kraft card sheet 4.5 x 6.5 in").put("w", "4.5").put("h", "6.5").put("unit", "in"))
            put(JSONObject().put("name", "4 x 6 in").put("w", "4").put("h", "6").put("unit", "in"))
            put(JSONObject().put("name", "5 x 7 in").put("w", "5").put("h", "7").put("unit", "in"))
            put(JSONObject().put("name", "Letter 8.5 x 11 in").put("w", "8.5").put("h", "11").put("unit", "in"))
        }
    }

    private fun pickPreset() {
        val list = presets()
        val names = Array(list.length()) { list.getJSONObject(it).optString("name") }
        AlertDialog.Builder(this).setTitle("Saved sizes")
            .setItems(names) { _, i ->
                val o = list.getJSONObject(i)
                val u = unitKeys.indexOf(o.optString("unit", "in")).coerceAtLeast(0)
                if (unitKeys[u] != lastUnit) { keepNumbers = true; unit.setSelection(u) }
                width.setText(o.optString("w")); height.setText(o.optString("h"))
            }
            .setNeutralButton("Delete one") { _, _ -> deletePreset() }
            .setNegativeButton("Close", null).show()
    }

    private fun deletePreset() {
        val list = presets()
        val names = Array(list.length()) { list.getJSONObject(it).optString("name") }
        AlertDialog.Builder(this).setTitle("Delete which size?")
            .setItems(names) { _, i -> list.remove(i); prefs.edit().putString("presets", list.toString()).apply() }
            .setNegativeButton("Cancel", null).show()
    }

    private fun savePreset() {
        val start = "${width.text} x ${height.text} ${unit.key(unitKeys)}"
        val name = EditText(this).apply { setText(start) }
        AlertDialog.Builder(this).setTitle("Name this size").setView(name)
            .setPositiveButton("Save") { _, _ ->
                val list = presets()
                list.put(JSONObject().put("name", name.text.toString()).put("w", width.text.toString())
                    .put("h", height.text.toString()).put("unit", unit.key(unitKeys)))
                prefs.edit().putString("presets", list.toString()).apply()
                say("Saved \"${name.text}\".")
            }.setNegativeButton("Cancel", null).show()
    }

    // ---------------- file ----------------
    private fun pickPdf() {
        startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/pdf"), 7)
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == 7 && resultCode == RESULT_OK) data?.data?.let { takePdf(it) }
    }

    private fun handleIntent(i: Intent?) {
        i ?: return
        val uri: Uri? = when (i.action) {
            Intent.ACTION_SEND -> if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
                                  else @Suppress("DEPRECATION") i.getParcelableExtra(Intent.EXTRA_STREAM)
            Intent.ACTION_VIEW -> i.data
            else -> null
        }
        if (uri != null) takePdf(uri)
    }

    private fun takePdf(uri: Uri) {
        val name = runCatching {
            contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                if (c.moveToFirst()) c.getString(0) else null
            }
        }.getOrNull() ?: "shared.pdf"
        worker.execute {
            val ok = runCatching {
                val tmp = File(filesDir, "incoming.pdf")
                contentResolver.openInputStream(uri)!!.use { i -> tmp.outputStream().use { i.copyTo(it) } }
                ParcelFileDescriptor.open(tmp, ParcelFileDescriptor.MODE_READ_ONLY).use { PdfRenderer(it).close() }  // is it a real PDF?
                tmp.renameTo(pdfFile)
            }.getOrDefault(false)
            if (ok) prefs.edit().putString("pdfName", name).apply()
            runOnUiThread {
                refreshFile()
                if (!ok) say("Could not open that file as a PDF.") else showPreview(test = false)
            }
        }
    }

    private fun refreshFile() {
        if (!pdfFile.exists()) { fileLabel.text = "No PDF yet."; return }
        val n = runCatching { ParcelFileDescriptor.open(pdfFile, ParcelFileDescriptor.MODE_READ_ONLY).use { pfd -> PdfRenderer(pfd).use { r -> r.pageCount to r.openPage(0).use { "${pt2in(it.width)} x ${pt2in(it.height)} in" } } } }.getOrNull()
        fileLabel.text = prefs.getString("pdfName", "PDF") + (if (n != null) "\n${n.first} pages, first page ${n.second}" else "")
    }

    private fun pt2in(pt: Int) = fmt(pt / 72.0)

    private fun pageList(text: String, count: Int): List<Int>? {
        val t = text.trim()
        if (t.isEmpty() || t.lowercase().startsWith("all")) return (0 until count).toList()
        val out = mutableListOf<Int>()
        for (part in t.split(',')) {
            val p = part.trim()
            if (p.isEmpty()) continue
            val ab = p.split('-').map { it.trim().toIntOrNull() }
            when {
                ab.size == 1 && ab[0] != null -> out.add(ab[0]!!)
                ab.size == 2 && ab[0] != null && ab[1] != null -> for (k in ab[0]!!..ab[1]!!) out.add(k)
                else -> return null
            }
        }
        if (out.isEmpty() || out.any { it < 1 || it > count }) return null
        return out.map { it - 1 }
    }

    // ---------------- preview ----------------
    private fun showPreview(test: Boolean) {
        val job = readJob() ?: return
        val place = placement()
        job.dpi = 40
        worker.execute {
            runCatching {
                val bmp = if (test) previewBitmap(TestPageSource(job, place), job.threshold) else {
                    if (!pdfFile.exists()) { say("Pick a PDF first."); return@execute }
                    ParcelFileDescriptor.open(pdfFile, ParcelFileDescriptor.MODE_READ_ONLY).use { pfd ->
                        PdfRenderer(pfd).use { r ->
                            val first = pageList(pages.text.toString(), r.pageCount)?.firstOrNull() ?: 0
                            previewBitmap(PdfPageSource(r, first, job, place), job.threshold)
                        }
                    }
                }
                runOnUiThread { preview.setImageBitmap(bmp) }
            }.onFailure { say("Preview failed: ${it.message}") }
        }
    }

    // ---------------- print ----------------
    private fun print(test: Boolean) {
        if (busy) return
        save()
        val host = ip.text.toString().trim()
        if (host.isEmpty()) { say("Type the printer's IP first, or tap Find printer."); return }
        val job = readJob() ?: return
        val place = placement()
        val n = (copies.text.toString().toIntOrNull() ?: 1).coerceIn(1, 99)
        val how = method.key(methodKeys)
        if (test) job.name = "Test page"
        setBusy(true)
        say("Getting ready…")
        worker.execute {
            var pfd: ParcelFileDescriptor? = null
            var r: PdfRenderer? = null
            try {
                val sources = mutableListOf<PageSource>()
                if (test) {
                    repeat(n) { sources.add(TestPageSource(job, place)) }
                } else {
                    if (!pdfFile.exists()) { say("Pick a PDF first."); return@execute }
                    val fd = ParcelFileDescriptor.open(pdfFile, ParcelFileDescriptor.MODE_READ_ONLY).also { pfd = it }
                    val rr = PdfRenderer(fd).also { r = it }
                    val list = pageList(pages.text.toString(), rr.pageCount)
                    if (list == null) { say("Pages box: use numbers 1 to ${rr.pageCount}, like 1-3,5."); return@execute }
                    repeat(n) { list.forEach { sources.add(PdfPageSource(rr, it, job, place)) } }
                }
                val total = sources.size
                val progress = Job.Progress { done, all -> say("Sent $done of $all…") }
                if (how == "ps") {
                    say("Connecting to $host…")
                    Socket().use { s ->
                        s.connect(InetSocketAddress(host, 9100), 7000)
                        s.soTimeout = 120_000
                        val out = BufferedOutputStream(s.getOutputStream(), 1 shl 16)
                        PsWriter.write(out, job, sources, progress)
                        out.flush()
                        s.shutdownOutput()
                        Thread.sleep(500)
                    }
                    say("Sent $total page${if (total == 1) "" else "s"} at ${sizeText(job)}." +
                        (if (job.tray == "manual") "\nFeed one sheet at a time into the manual slot when the printer asks." else ""))
                } else {
                    say("Sending the AirPrint way to $host…")
                    val res = Ipp.printPwg(host, job) { out -> PwgWriter.write(out, job, sources, progress) }
                    say(if (res.ok()) "Printer took $total page${if (total == 1) "" else "s"} at ${sizeText(job)}.\nAnswer: ${res.statusText()}" +
                            (if (job.tray == "manual") "\nFeed one sheet at a time into the manual slot." else "")
                        else "Printer said no: ${res.statusText()}\nTry Check printer, or send as PostScript.")
                }
            } catch (e: Throwable) {
                say("Could not print: ${e.message ?: e.javaClass.simpleName}\nCheck the IP and that the phone is on the same Wi-Fi.")
            } finally {
                runCatching { r?.close() }
                runCatching { pfd?.close() }
                setBusy(false)
            }
        }
    }

    private fun sizeText(job: Job) = "${fmt(job.widthPt / 72)} x ${fmt(job.heightPt / 72)} in"

    // ---------------- printer ----------------
    private fun findPrinter() {
        say("Looking for printers on this Wi-Fi…")
        Finder(this).find(6) { found ->
            if (found.isEmpty()) { say("No printer found. Type the IP from the printer: Menu > Network > WLAN > TCP/IP > IP Address."); return@find }
            val ips = found.keys.toList()
            val labels = ips.map { "${found[it]}\n$it" }.toTypedArray()
            AlertDialog.Builder(this).setTitle("Printers found").setItems(labels) { _, i ->
                ip.setText(ips[i]); save(); say("Printer set to ${ips[i]}.")
            }.setNegativeButton("Cancel", null).show()
            say("")
        }
    }

    private fun checkPrinter() {
        val host = ip.text.toString().trim()
        if (host.isEmpty()) { say("Type the printer's IP first, or tap Find printer."); return }
        say("Asking the printer…")
        worker.execute {
            val ps = runCatching { Socket().use { it.connect(InetSocketAddress(host, 9100), 4000) }; true }.getOrDefault(false)
            val res = runCatching { Ipp.getAttributes(host) }
            runOnUiThread {
                val sb = StringBuilder()
                sb.append("PostScript port 9100: ").append(if (ps) "open" else "no answer").append("\n")
                res.onFailure { sb.append("AirPrint (IPP 631): no answer (${it.message})\n") }
                res.onSuccess { a ->
                    sb.append("AirPrint (IPP 631): ").append(a.statusText()).append("\n\n")
                    val src = a.all("media-source-supported")
                    val types = a.all("media-type-supported")
                    val pickSrc = listOf("manual", "by-pass-tray", "manual-feed").firstOrNull { it in src } ?: ""
                    val pickType = types.firstOrNull { it.contains("heavyweight") } ?: types.firstOrNull { it.contains("thick") || it.contains("cardstock") || it.contains("cover") } ?: ""
                    if (src.isNotEmpty()) ippSource.setText(pickSrc)
                    if (types.isNotEmpty()) ippType.setText(pickType)
                    sb.append("Saved for the AirPrint way: tray \"").append(pickSrc).append("\", paper \"").append(pickType).append("\"\n\n")
                    for ((k, v) in a.attrs) {
                        if (k.startsWith("attributes-")) continue
                        sb.append(k).append(":\n  ").append(v.joinToString(", ")).append("\n")
                    }
                    save()
                }
                val tv = TextView(this).apply { text = sb.toString(); setTextIsSelectable(true); setPadding(px(18), px(10), px(18), px(10)); textSize = 13f }
                AlertDialog.Builder(this).setTitle("Printer check").setView(ScrollView(this).apply { addView(tv) })
                    .setPositiveButton("OK", null).show()
                say(if (ps || res.isSuccess) "Printer answered." else "Printer did not answer. Check the IP and the Wi-Fi.")
            }
        }
    }
}
