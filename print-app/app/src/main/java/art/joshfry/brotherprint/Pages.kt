package art.joshfry.brotherprint

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.DashPathEffect
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Typeface
import android.graphics.pdf.PdfRenderer
import art.joshfry.brotherprint.core.Job
import art.joshfry.brotherprint.core.PageSource
import kotlin.math.min

/** Where a PDF page lands on the paper. turn: -1 = auto, else 0/90/180/270 clockwise. */
data class Placement(val turn: Int, val fit: Boolean, val nudgeRightMm: Double, val nudgeDownMm: Double) {

    fun rotation(pw: Int, ph: Int, job: Job): Int {
        if (turn >= 0) return turn
        val pageWide = pw > ph
        val paperWide = job.widthPt > job.heightPt
        return if (pw != ph && pageWide != paperWide) 90 else 0
    }

    /** PDF points -> paper pixels at job.dpi */
    fun matrix(pw: Int, ph: Int, job: Job): Matrix {
        val rot = rotation(pw, ph, job)
        val m = Matrix()
        when (rot) {
            90 -> { m.postRotate(90f); m.postTranslate(ph.toFloat(), 0f) }
            180 -> { m.postRotate(180f); m.postTranslate(pw.toFloat(), ph.toFloat()) }
            270 -> { m.postRotate(270f); m.postTranslate(0f, pw.toFloat()) }
        }
        val rw = if (rot % 180 == 0) pw else ph
        val rh = if (rot % 180 == 0) ph else pw
        val wpx = job.widthPx().toFloat()
        val hpx = job.heightPx().toFloat()
        val s = if (fit) min(wpx / rw, hpx / rh) else job.dpi / 72f
        m.postScale(s, s)
        m.postTranslate((wpx - rw * s) / 2f + mmToPx(nudgeRightMm, job), (hpx - rh * s) / 2f + mmToPx(nudgeDownMm, job))
        return m
    }
}

fun mmToPx(mm: Double, job: Job) = (mm / 25.4 * job.dpi).toFloat()

/** Shared band bitmap so a long job does not make a new one for every page. */
private class BandBuffer {
    var bmp: Bitmap? = null
    var px: IntArray? = null
    fun get(w: Int, rows: Int): Bitmap {
        val b = bmp
        if (b != null && b.width == w && b.height == rows) return b
        b?.recycle()
        return Bitmap.createBitmap(w, rows, Bitmap.Config.ARGB_8888).also { bmp = it; px = IntArray(w * rows) }
    }

    fun toGray(b: Bitmap, rows: Int, gray: ByteArray) {
        val w = b.width
        val p = px!!
        b.getPixels(p, 0, w, 0, 0, w, rows)
        for (i in 0 until w * rows) {
            val c = p[i]
            val l = (((c shr 16) and 0xFF) * 299 + ((c shr 8) and 0xFF) * 587 + (c and 0xFF) * 114) / 1000
            gray[i] = l.toByte()
        }
    }
}

private val sharedBand = BandBuffer()

abstract class BandedSource(protected val job: Job) : PageSource {
    override fun width() = job.widthPx()
    override fun height() = job.heightPx()

    override fun band(y0: Int, rows: Int, gray: ByteArray) {
        synchronized(sharedBand) {
            val b = sharedBand.get(width(), rows)
            b.eraseColor(Color.WHITE)
            draw(b, y0)
            sharedBand.toGray(b, rows, gray)
        }
    }

    abstract fun draw(b: Bitmap, y0: Int)
}

/** One page of the PDF. Opens the page on first use; close() lets the next page open. */
class PdfPageSource(private val r: PdfRenderer, private val index: Int, job: Job, private val place: Placement) : BandedSource(job) {
    private var page: PdfRenderer.Page? = null

    override fun draw(b: Bitmap, y0: Int) {
        val p = page ?: r.openPage(index).also { page = it }
        val m = place.matrix(p.width, p.height, job)
        m.postTranslate(0f, -y0.toFloat())
        p.render(b, null, m, PdfRenderer.Page.RENDER_MODE_FOR_PRINT)
    }

    override fun close() { page?.close(); page = null }
}

/** Alignment page: solid box 3 mm in from the edge, dashed box 6 mm in, size and TOP marks. */
class TestPageSource(job: Job, private val place: Placement) : BandedSource(job) {
    override fun draw(b: Bitmap, y0: Int) {
        val c = Canvas(b)
        c.translate(mmToPx(place.nudgeRightMm, job), mmToPx(place.nudgeDownMm, job) - y0)
        val w = job.widthPx().toFloat()
        val h = job.heightPx().toFloat()
        val mm = job.dpi / 25.4f
        val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.BLACK; style = Paint.Style.STROKE; strokeWidth = 0.35f * mm }
        val i3 = 3 * mm
        c.drawRect(i3, i3, w - i3, h - i3, line)
        val dash = Paint(line).apply { pathEffect = DashPathEffect(floatArrayOf(2 * mm, 1.5f * mm), 0f) }
        val i6 = 6 * mm
        c.drawRect(i6, i6, w - i6, h - i6, dash)
        // centre cross
        c.drawLine(w / 2 - 5 * mm, h / 2, w / 2 + 5 * mm, h / 2, line)
        c.drawLine(w / 2, h / 2 - 5 * mm, w / 2, h / 2 + 5 * mm, line)
        val text = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.BLACK; textAlign = Paint.Align.CENTER; typeface = Typeface.DEFAULT_BOLD
            textSize = min(4.5f * mm, w / 14f)
        }
        // TOP arrow
        val ay = 10 * mm
        val arrow = Path().apply { moveTo(w / 2, ay); lineTo(w / 2 - 3 * mm, ay + 4 * mm); lineTo(w / 2 + 3 * mm, ay + 4 * mm); close() }
        c.drawPath(arrow, Paint(text).apply { style = Paint.Style.FILL })
        c.drawText("TOP", w / 2, ay + 4 * mm + text.textSize * 1.1f, text)
        val small = Paint(text).apply { typeface = Typeface.DEFAULT; textSize = text.textSize * 0.62f }
        val wIn = job.widthPt / 72.0
        val hIn = job.heightPt / 72.0
        val y = h / 2 + 12 * mm
        c.drawText(String.format("%.2f x %.2f in", wIn, hIn), w / 2, y, text)
        c.drawText(String.format("(%.1f x %.1f mm)", wIn * 25.4, hIn * 25.4), w / 2, y + small.textSize * 1.4f, small)
        c.drawText("Solid box: 3 mm in from the edge", w / 2, y + small.textSize * 3f, small)
        c.drawText("Dashed box: 6 mm in", w / 2, y + small.textSize * 4.4f, small)
        c.drawText("Brother Print test page", w / 2, h - 10 * mm, small)
    }

    override fun close() {}
}

/** Small picture of a page as it will print (black and white, like the printer). */
fun previewBitmap(src: PageSource, threshold: Int): Bitmap {
    val w = src.width()
    val h = src.height()
    val g = ByteArray(w * h)
    src.band(0, h, g)
    src.close()
    val px = IntArray(w * h) { if ((g[it].toInt() and 0xFF) < threshold) Color.BLACK else Color.WHITE }
    return Bitmap.createBitmap(px, w, h, Bitmap.Config.ARGB_8888)
}
