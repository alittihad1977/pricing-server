package com.alittihad.pricing

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.media.MediaPlayer
import android.os.Build
import android.os.IBinder

class AdhanPlaybackService : Service() {
    private var player: MediaPlayer? = null
    private val channelId = "adhan_playback"

    override fun onCreate() {
        super.onCreate()
        createChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val prayer = intent?.getStringExtra("prayer") ?: "الصلاة"
        startForeground(41, buildNotification(prayer))
        player?.release()
        player = MediaPlayer.create(this, R.raw.adhan)?.apply {
            setOnCompletionListener {
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
            }
            setOnErrorListener { mp, _, _ ->
                mp.release()
                player = null
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                true
            }
            start()
        }
        if (player == null) {
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
        }
        // Keep the foreground playback service eligible for restart if Android reclaims its process.
        return START_STICKY
    }

    private fun createChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(channelId, "تشغيل الأذان", NotificationManager.IMPORTANCE_LOW)
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }

    private fun buildNotification(prayer: String): Notification {
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, channelId)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(this)
        }
        return builder.setSmallIcon(android.R.drawable.ic_lock_silent_mode_off)
            .setContentTitle("حان موعد أذان $prayer")
            .setContentText("شركة الاتحاد - لوحة التسعير")
            .setOngoing(true)
            .build()
    }

    override fun onDestroy() {
        player?.release()
        player = null
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}