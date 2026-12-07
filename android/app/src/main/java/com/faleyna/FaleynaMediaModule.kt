package com.faleyna

import android.app.Activity
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.provider.OpenableColumns
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import java.util.concurrent.Executors
import kotlin.math.max

class FaleynaMediaModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
    private val io = Executors.newSingleThreadExecutor()
    private var pendingPromise: Promise? = null

    private val activityListener: ActivityEventListener = object : BaseActivityEventListener() {
        override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
            if (requestCode != REQUEST_PICK_IMAGE) return
            val promise = pendingPromise ?: return
            pendingPromise = null
            if (resultCode != Activity.RESULT_OK || data?.data == null) {
                promise.reject("PICK_CANCELLED", "Fotoğraf seçimi iptal edildi.")
                return
            }
            val uri = data.data!!
            io.execute { processPickedUri(uri, promise) }
        }
    }

    init {
        reactContext.addActivityEventListener(activityListener)
    }

    override fun getName(): String = "FaleynaMedia"

    @ReactMethod
    fun pickJpeg(promise: Promise) {
        val activity = reactApplicationContext.currentActivity
        if (activity == null) {
            promise.reject("NO_ACTIVITY", "Aktif ekran bulunamadı.")
            return
        }
        if (pendingPromise != null) {
            promise.reject("PICKER_BUSY", "Fotoğraf seçici zaten açık.")
            return
        }
        pendingPromise = promise
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "image/*"
        }
        activity.startActivityForResult(intent, REQUEST_PICK_IMAGE)
    }

    private fun processPickedUri(uri: Uri, promise: Promise) {
        try {
            val resolver = reactApplicationContext.contentResolver
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
                promise.reject("INVALID_IMAGE", "Seçilen dosya geçerli bir görsel değil.")
                return
            }

            var sample = 1
            val maxEdge = max(bounds.outWidth, bounds.outHeight)
            while (maxEdge / sample > 1600) sample *= 2

            val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sample }
            val decoded = resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, decodeOpts) }
            if (decoded == null) {
                promise.reject("DECODE_FAILED", "Fotoğraf açılamadı.")
                return
            }

            val scaled = scaleDownIfNeeded(decoded, 1600)
            val fileName = "${UUID.randomUUID()}.jpg"
            val outFile = File(reactApplicationContext.cacheDir, fileName)
            var quality = 85
            do {
                FileOutputStream(outFile).use { out ->
                    scaled.compress(Bitmap.CompressFormat.JPEG, quality, out)
                }
                quality -= 13
            } while (outFile.length() > 2_000_000 && quality >= 50)

            if (scaled !== decoded) scaled.recycle()
            decoded.recycle()

            val displayName = resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                if (c.moveToFirst()) c.getString(0) else null
            } ?: fileName

            val map = Arguments.createMap().apply {
                putString("uri", Uri.fromFile(outFile).toString())
                putString("fileName", displayName.substringBeforeLast('.') + ".jpg")
                putString("type", "image/jpeg")
                putDouble("size", outFile.length().toDouble())
            }
            promise.resolve(map)
        } catch (ex: Exception) {
            promise.reject("PICK_FAILED", ex.message ?: "Fotoğraf işlenemedi.", ex)
        }
    }

    private fun scaleDownIfNeeded(bmp: Bitmap, maxDim: Int): Bitmap {
        val longest = max(bmp.width, bmp.height)
        if (longest <= maxDim) return bmp
        val ratio = maxDim.toDouble() / longest.toDouble()
        val w = (bmp.width * ratio).toInt().coerceAtLeast(1)
        val h = (bmp.height * ratio).toInt().coerceAtLeast(1)
        return Bitmap.createScaledBitmap(bmp, w, h, true)
    }

    companion object {
        private const val REQUEST_PICK_IMAGE = 4109
    }
}
