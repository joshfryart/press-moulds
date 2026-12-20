package art.joshfry.mouldmaker

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import androidx.core.app.NotificationCompat

/** Bake timer: an alarm at the end time that rings even when the app is closed or the phone sleeps. */
object BakeAlarm {
    private const val CH = "bake"
    private const val REQ = 7

    private fun fire(ctx: Context, text: String) = PendingIntent.getBroadcast(ctx, REQ,
        Intent(ctx, BakeReceiver::class.java).putExtra("text", text),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    private fun open(ctx: Context) = PendingIntent.getActivity(ctx, REQ,
        Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    /** Returns "exact" or "close" (the phone only allows an alarm that may run a little late). */
    fun set(ctx: Context, at: Long, text: String): String {
        val am = ctx.getSystemService(AlarmManager::class.java)
        val pi = fire(ctx, text)
        am.cancel(pi)
        return if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) {
            am.setAlarmClock(AlarmManager.AlarmClockInfo(at, open(ctx)), pi); "exact"
        } else { am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi); "close" }
    }

    fun cancel(ctx: Context) {
        ctx.getSystemService(AlarmManager::class.java).cancel(fire(ctx, ""))
        ctx.getSystemService(NotificationManager::class.java).cancel(REQ)
    }

    fun ring(ctx: Context, text: String) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel(CH) == null) {
            nm.createNotificationChannel(NotificationChannel(CH, "Bake timer", NotificationManager.IMPORTANCE_HIGH).apply {
                description = "Rings when the clay is done baking"
                enableVibration(true); vibrationPattern = longArrayOf(0, 600, 300, 600, 300, 600)
                setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
                    AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
            })
        }
        val n = NotificationCompat.Builder(ctx, CH)
            .setSmallIcon(R.drawable.ic_launcher_fg)
            .setContentTitle("Bake done")
            .setContentText(text.ifBlank { "Take the clay out of the oven." })
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setContentIntent(open(ctx))
            .setAutoCancel(true)
            .build()
        try { nm.notify(REQ, n) } catch (e: SecurityException) { }
    }
}

class BakeReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) { BakeAlarm.ring(ctx, intent.getStringExtra("text") ?: "") }
}
