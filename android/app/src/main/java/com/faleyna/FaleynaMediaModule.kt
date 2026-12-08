package com.faleyna

import android.Manifest
import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.provider.OpenableColumns
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.PermissionAwareActivity
import com.facebook.react.modules.core.PermissionListener
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import java.util.concurrent.Executors
import kotlin.math.max

class FaleynaMediaModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext), PermissionListener {
    private val io = Executors.newSingleThreadExecutor()
    private var pendingPromise: Promise? = null
    private var pendingCaptureFile: File? = null
    private var permissionPromise: Promise? = null

    private val activityListener: ActivityEventListener = object : BaseActivityEventListener() {
        override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
            if (requestCode != REQUEST_PICK_IMAGE && requestCode != REQUEST_CAPTURE_IMAGE) return
            val promise = pendingPromise ?: return
            pendingPromise = null
            val captureFile = pendingCaptureFile
            pendingCaptureFile = null

            if (resultCode != Activity.RESULT_OK) {
                captureFile?.delete()
                promise.reject("PICK_CANCELLED", "Fotoğraf seçimi iptal edildi.")
                return
            }

            if (requestCode == REQUEST_CAPTURE_IMAGE) {
                if (captureFile == null || !captureFile.exists()) {
                    promise.reject("CAPTURE_FAILED", "Çekilen fotoğraf bulunamadı.")
                    return
                }
                io.execute {
                    try {
                        processUri(Uri.fromFile(captureFile), "camera_${UUID.randomUUID()}.jpg", promise)
                    } finally {
                        captureFile.delete()
                    }
                }
                return
            }

            val uri = data?.data
            if (uri == null) {
                promise.reject("PICK_CANCELLED", "Fotoğraf seçimi iptal edildi.")
                return
            }
            io.execute { processUri(uri, null, promise) }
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

    @ReactMethod
    fun saveImageToGallery(uriString: String, promise: Promise) {
        io.execute {
            try {
                val srcUri = Uri.parse(uriString)
                val resolver = reactApplicationContext.contentResolver
                val fileName = "faleyna-share-${System.currentTimeMillis()}.png"
                val values = ContentValues().apply {
                    put(MediaStore.Images.Media.DISPLAY_NAME, fileName)
                    put(MediaStore.Images.Media.MIME_TYPE, "image/png")
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/Faleyna")
                        put(MediaStore.Images.Media.IS_PENDING, 1)
                    }
                }
                val destUri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
                    ?: throw IllegalStateException("Galeri kaydı oluşturulamadı.")
                resolver.openOutputStream(destUri)?.use { out ->
                    val input = if (srcUri.scheme == "content") resolver.openInputStream(srcUri) else File(srcUri.path ?: uriString).inputStream()
                    input?.use { it.copyTo(out) } ?: throw IllegalStateException("Kaynak dosya okunamadı.")
                } ?: throw IllegalStateException("Hedef dosya açılamadı.")
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val done = ContentValues().apply { put(MediaStore.Images.Media.IS_PENDING, 0) }
                    resolver.update(destUri, done, null, null)
                }
                promise.resolve(destUri.toString())
            } catch (ex: Exception) {
                promise.reject("SAVE_FAILED", ex.message ?: "Görsel galeriye kaydedilemedi.", ex)
            }
        }
    }

    @ReactMethod
    fun captureJpeg(promise: Promise) {
        val activity = reactApplicationContext.currentActivity
        if (activity == null) {
            promise.reject("NO_ACTIVITY", "Aktif ekran bulunamadı.")
            return
        }
        if (pendingPromise != null || permissionPromise != null) {
            promise.reject("PICKER_BUSY", "Kamera veya fotoğraf seçici zaten açık.")
            return
        }
        val granted = ContextCompat.checkSelfPermission(reactApplicationContext, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        if (!granted) {
            val permActivity = activity as? PermissionAwareActivity
            if (permActivity == null) {
                promise.reject("PERMISSION_DENIED", "Kamera izni gerekli.")
                return
            }
            permissionPromise = promise
            permActivity.requestPermissions(arrayOf(Manifest.permission.CAMERA), REQUEST_CAMERA_PERMISSION, this)
            return
        }
        launchCamera(activity, promise)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<String>, grantResults: IntArray): Boolean {
        if (requestCode != REQUEST_CAMERA_PERMISSION) return false
        val promise = permissionPromise ?: return true
        permissionPromise = null
        val granted = grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED
        val activity = reactApplicationContext.currentActivity
        if (!granted || activity == null) {
            promise.reject("PERMISSION_DENIED", "Kamera izni verilmedi.")
            return true
        }
        launchCamera(activity, promise)
        return true
    }

    private fun launchCamera(activity: Activity, promise: Promise) {
        val captureIntent = Intent(MediaStore.ACTION_IMAGE_CAPTURE)
        if (captureIntent.resolveActivity(activity.packageManager) == null) {
            promise.reject("CAMERA_UNAVAILABLE", "Bu cihazda kamera uygulaması bulunamadı.")
            return
        }
        try {
            val dir = File(reactApplicationContext.cacheDir, "captures").apply { mkdirs() }
            val file = File(dir, "raw_${UUID.randomUUID()}.jpg")
            val contentUri = FileProvider.getUriForFile(activity, "${activity.packageName}.fileprovider", file)
            pendingPromise = promise
            pendingCaptureFile = file
            captureIntent.putExtra(MediaStore.EXTRA_OUTPUT, contentUri)
            captureIntent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
            activity.startActivityForResult(captureIntent, REQUEST_CAPTURE_IMAGE)
        } catch (ex: Exception) {
            pendingPromise = null
            pendingCaptureFile?.delete()
            pendingCaptureFile = null
            promise.reject("CAMERA_FAILED", ex.message ?: "Kamera başlatılamadı.", ex)
        }
    }

    private fun processUri(uri: Uri, fallbackName: String?, promise: Promise) {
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
            while (maxEdge / sample > 1280) sample *= 2

            val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sample }
            val decoded = resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, decodeOpts) }
            if (decoded == null) {
                promise.reject("DECODE_FAILED", "Fotoğraf açılamadı.")
                return
            }

            val orientation = resolver.openInputStream(uri)?.use { stream ->
                ExifInterface(stream).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
            } ?: ExifInterface.ORIENTATION_NORMAL

            val oriented = applyExifOrientation(decoded, orientation)
            if (oriented !== decoded) decoded.recycle()

            val scaled = scaleDownIfNeeded(oriented, 1280)
            if (scaled !== oriented) oriented.recycle()

            val fileName = "${UUID.randomUUID()}.jpg"
            val outFile = File(reactApplicationContext.cacheDir, fileName)
            var quality = 88
            do {
                FileOutputStream(outFile).use { out ->
                    scaled.compress(Bitmap.CompressFormat.JPEG, quality, out)
                }
                quality -= 10
            } while (outFile.length() > 2_000_000 && quality >= 68)

            scaled.recycle()

            val displayName = fallbackName ?: resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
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

    private fun applyExifOrientation(bmp: Bitmap, orientation: Int): Bitmap {
        val m = Matrix()
        when (orientation) {
            ExifInterface.ORIENTATION_ROTATE_90 -> m.postRotate(90f)
            ExifInterface.ORIENTATION_ROTATE_180 -> m.postRotate(180f)
            ExifInterface.ORIENTATION_ROTATE_270 -> m.postRotate(270f)
            ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> m.preScale(-1f, 1f)
            ExifInterface.ORIENTATION_FLIP_VERTICAL -> m.preScale(1f, -1f)
            else -> return bmp
        }
        return Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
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
        private const val REQUEST_CAPTURE_IMAGE = 4110
        private const val REQUEST_CAMERA_PERMISSION = 4111
    }
}
