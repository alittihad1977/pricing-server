package com.alittihad.pricing

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build

class AdhanAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val prayer = intent.getStringExtra("prayer")
        if (!prayer.isNullOrBlank()) {
            val service = Intent(context, AdhanPlaybackService::class.java).putExtra("prayer", prayer)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(service)
            else context.startService(service)
        }
        AdhanScheduler.scheduleToday(context)
    }
}

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) AdhanScheduler.scheduleToday(context)
    }
}