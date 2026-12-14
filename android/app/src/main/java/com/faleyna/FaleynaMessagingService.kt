package com.faleyna

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class FaleynaMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        super.onNewToken(token)
        getSharedPreferences("faleyna_device", Context.MODE_PRIVATE)
            .edit()
            .putString("fcm_token", token)
            .apply()
    }

    override fun onMessageReceived(remoteMessage: RemoteMessage) {
        super.onMessageReceived(remoteMessage)
        val readingId = remoteMessage.data["readingId"] ?: ""
        val title = remoteMessage.notification?.title ?: remoteMessage.data["title"] ?: "Faleyna"
        val body = remoteMessage.notification?.body ?: remoteMessage.data["body"] ?: "Yorumun hazır! Açmak için dokun."

        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            nm.createNotificationChannel(NotificationChannel("faleyna_readings", "Hazır Yorumlar", NotificationManager.IMPORTANCE_DEFAULT))
        }
        val uri = when (remoteMessage.data["kind"]) {
            "calendar" -> Uri.parse("faleyna://reading/calendar")
            "sky_event" -> Uri.parse("faleyna://reading/sky")
            "streak_rescue" -> Uri.parse("faleyna://reading/home")
            else -> if (readingId.isNotBlank()) Uri.parse("faleyna://reading/$readingId") else Uri.parse("faleyna://reading/home")
        }
        val openIntent = Intent(Intent.ACTION_VIEW, uri, this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pending = PendingIntent.getActivity(this, readingId.hashCode(), openIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val notification = NotificationCompat.Builder(this, "faleyna_readings")
            .setSmallIcon(R.drawable.ic_notification_confetti)
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            .setContentIntent(pending)
            .build()
        nm.notify(if (readingId.isNotBlank()) readingId.hashCode() else 9001, notification)
    }
}
