package com.faleyna

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.PermissionAwareActivity
import com.facebook.react.modules.core.PermissionListener
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import java.util.UUID

class FaleynaDeviceModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext), PermissionListener {
    private var permissionPromise: Promise? = null

    override fun getName(): String = "FaleynaDevice"

    private fun stableDeviceId(): String {
        val prefs = reactApplicationContext.getSharedPreferences("faleyna_device", Context.MODE_PRIVATE)
        val existing = prefs.getString("device_id", null)
        if (!existing.isNullOrBlank()) return existing
        val created = UUID.randomUUID().toString()
        prefs.edit().putString("device_id", created).apply()
        return created
    }

    @ReactMethod
    fun getDeviceInfo(promise: Promise) {
        val prefs = reactApplicationContext.getSharedPreferences("faleyna_device", Context.MODE_PRIVATE)
        val cachedToken = prefs.getString("fcm_token", null)
        if (FirebaseApp.getApps(reactApplicationContext).isNotEmpty()) {
            FirebaseMessaging.getInstance().token
                .addOnSuccessListener { liveToken ->
                    prefs.edit().putString("fcm_token", liveToken).apply()
                    val map = Arguments.createMap().apply {
                        putString("deviceId", stableDeviceId())
                        putString("platform", "android")
                        putString("osVersion", Build.VERSION.SDK_INT.toString())
                        putString("pushToken", liveToken)
                    }
                    promise.resolve(map)
                }
                .addOnFailureListener {
                    val map = Arguments.createMap().apply {
                        putString("deviceId", stableDeviceId())
                        putString("platform", "android")
                        putString("osVersion", Build.VERSION.SDK_INT.toString())
                        putString("pushToken", cachedToken)
                    }
                    promise.resolve(map)
                }
            return
        }
        val map = Arguments.createMap().apply {
            putString("deviceId", stableDeviceId())
            putString("platform", "android")
            putString("osVersion", Build.VERSION.SDK_INT.toString())
            putString("pushToken", cachedToken)
        }
        promise.resolve(map)
    }

    @ReactMethod
    fun getNotificationStatus(promise: Promise) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            val enabled = NotificationManagerCompat.from(reactApplicationContext).areNotificationsEnabled()
            promise.resolve(if (enabled) "granted" else "denied")
            return
        }
        val granted = ContextCompat.checkSelfPermission(reactApplicationContext, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        promise.resolve(if (granted) "granted" else "denied")
    }

    @ReactMethod
    fun requestNotificationPermission(promise: Promise) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            val enabled = NotificationManagerCompat.from(reactApplicationContext).areNotificationsEnabled()
            promise.resolve(if (enabled) "granted" else "denied")
            return
        }
        val granted = ContextCompat.checkSelfPermission(reactApplicationContext, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        if (granted) {
            promise.resolve("granted")
            return
        }
        val permActivity = reactApplicationContext.currentActivity as? PermissionAwareActivity
        if (permActivity == null || permissionPromise != null) {
            promise.resolve("denied")
            return
        }
        permissionPromise = promise
        permActivity.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQUEST_NOTIF_PERMISSION, this)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<String>, grantResults: IntArray): Boolean {
        if (requestCode != REQUEST_NOTIF_PERMISSION) return false
        val promise = permissionPromise ?: return true
        permissionPromise = null
        val granted = grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED
        promise.resolve(if (granted) "granted" else "denied")
        return true
    }

    @ReactMethod
    fun notifyReadingReady(readingId: String, title: String, body: String, promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                ContextCompat.checkSelfPermission(reactApplicationContext, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
            ) {
                promise.resolve(false)
                return
            }
            val nm = reactApplicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val channel = NotificationChannel(CHANNEL_ID, "Hazır Yorumlar", NotificationManager.IMPORTANCE_DEFAULT)
                nm.createNotificationChannel(channel)
            }
            val openIntent = Intent(Intent.ACTION_VIEW, Uri.parse("faleyna://reading/$readingId"), reactApplicationContext, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val pending = PendingIntent.getActivity(
                reactApplicationContext,
                readingId.hashCode(),
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val notification = NotificationCompat.Builder(reactApplicationContext, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle(title)
                .setContentText(body)
                .setAutoCancel(true)
                .setContentIntent(pending)
                .build()
            nm.notify(readingId.hashCode(), notification)
            promise.resolve(true)
        } catch (_: Exception) {
            promise.resolve(false)
        }
    }

    companion object {
        private const val CHANNEL_ID = "faleyna_readings"
        private const val REQUEST_NOTIF_PERMISSION = 4112
    }
}
