package com.alittihad.pricing

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.Executors

object AdhanScheduler {
    private val executor = Executors.newSingleThreadExecutor()
    private val zone = TimeZone.getTimeZone("Asia/Damascus")
    private val prayers = listOf("Fajr" to "الفجر", "Dhuhr" to "الظهر", "Asr" to "العصر", "Maghrib" to "المغرب", "Isha" to "العشاء")

    fun scheduleToday(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val manager = context.getSystemService(AlarmManager::class.java)
            if (!manager.canScheduleExactAlarms()) return
        }
        executor.execute {
            var connection: HttpURLConnection? = null
            try {
                val url = URL("https://api.aladhan.com/v1/timings?latitude=36.2021&longitude=37.1343&method=3&school=0")
                connection = (url.openConnection() as HttpURLConnection).apply {
                    connectTimeout = 12000
                    readTimeout = 12000
                    requestMethod = "GET"
                }
                val response = connection.inputStream.bufferedReader().use { it.readText() }
                val timings = JSONObject(response).getJSONObject("data").getJSONObject("timings")
                val format = SimpleDateFormat("HH:mm", Locale.US).apply { timeZone = zone }
                val now = Calendar.getInstance(zone).timeInMillis
                for ((key, label) in prayers) {
                    val raw = timings.getString(key).substringBefore(" ")
                    val parsed = format.parse(raw) ?: continue
                    val target = Calendar.getInstance(zone).apply {
                        timeInMillis = now
                        val parts = format.format(parsed).split(":")
                        set(Calendar.HOUR_OF_DAY, parts[0].toInt())
                        set(Calendar.MINUTE, parts[1].toInt())
                        set(Calendar.SECOND, 0)
                        set(Calendar.MILLISECOND, 0)
                    }.timeInMillis
                    if (target > now + 5000) setAlarm(context, key.hashCode(), target, label)
                }
                scheduleMidnightRefresh(context)
            } catch (_: Exception) {
                // A later app launch or boot event retries scheduling; no false success is shown.
            } finally {
                connection?.disconnect()
            }
        }
    }

    private fun setAlarm(context: Context, id: Int, at: Long, prayer: String) {
        val intent = Intent(context, AdhanAlarmReceiver::class.java).putExtra("prayer", prayer)
        val pending = PendingIntent.getBroadcast(context, id, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val manager = context.getSystemService(AlarmManager::class.java)
        manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending)
    }

    private fun scheduleMidnightRefresh(context: Context) {
        val next = Calendar.getInstance(zone).apply {
            add(Calendar.DAY_OF_YEAR, 1)
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 5)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }.timeInMillis
        val intent = Intent(context, AdhanAlarmReceiver::class.java)
        val pending = PendingIntent.getBroadcast(context, 9001, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        context.getSystemService(AlarmManager::class.java).setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pending)
    }
}