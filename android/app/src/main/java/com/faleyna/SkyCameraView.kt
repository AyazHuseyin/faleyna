package com.faleyna

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Matrix
import android.graphics.SurfaceTexture
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CaptureRequest
import android.os.Handler
import android.os.Looper
import android.util.Size
import android.view.Surface
import android.view.TextureView
import android.widget.FrameLayout
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.ReactContext
import com.facebook.react.bridge.Arguments
import com.facebook.react.uimanager.events.RCTEventEmitter

class SkyCameraView(private val reactContext: ReactContext) : FrameLayout(reactContext), LifecycleEventListener {
    private val texture = TextureView(reactContext)
    private val handler = Handler(Looper.getMainLooper())
    private var camera: CameraDevice? = null
    private var session: CameraCaptureSession? = null
    private var surface: Surface? = null
    private var active = false
    private var opening = false
    private var generation = 0

    init {
        addView(texture, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
        texture.surfaceTextureListener = object : TextureView.SurfaceTextureListener {
            override fun onSurfaceTextureAvailable(surface: SurfaceTexture, width: Int, height: Int) = openCamera()
            override fun onSurfaceTextureSizeChanged(surface: SurfaceTexture, width: Int, height: Int) = Unit
            override fun onSurfaceTextureUpdated(surface: SurfaceTexture) = Unit
            override fun onSurfaceTextureDestroyed(surface: SurfaceTexture): Boolean {
                closeCamera()
                return true
            }
        }
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        active = true
        reactContext.addLifecycleEventListener(this)
        openCamera()
    }

    override fun onDetachedFromWindow() {
        active = false
        reactContext.removeLifecycleEventListener(this)
        closeCamera()
        super.onDetachedFromWindow()
    }

    override fun onHostResume() { active = true; openCamera() }
    override fun onHostPause() { active = false; closeCamera() }
    override fun onHostDestroy() { active = false; closeCamera() }

    private fun openCamera() {
        if (!active || !texture.isAvailable || opening || camera != null ||
            ContextCompat.checkSelfPermission(reactContext, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) return
        val manager = reactContext.getSystemService(Context.CAMERA_SERVICE) as CameraManager
        try {
            val cameraId = manager.cameraIdList.firstOrNull {
                manager.getCameraCharacteristics(it).get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_BACK
            } ?: run { reportError(); return }
            val characteristics = manager.getCameraCharacteristics(cameraId)
            val sizes = characteristics.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
                ?.getOutputSizes(SurfaceTexture::class.java) ?: run { reportError(); return }
            val size = sizes.filter { it.width <= 1920 && it.height <= 1080 }
                .minByOrNull { kotlin.math.abs(it.width.toFloat() / it.height - 16f / 9f) * 1000 + kotlin.math.abs(it.width - 1280) }
                ?: sizes.first()
            opening = true
            val ticket = ++generation
            manager.openCamera(cameraId, object : CameraDevice.StateCallback() {
                override fun onOpened(device: CameraDevice) {
                    if (ticket != generation || !active || !texture.isAvailable) { device.close(); return }
                    opening = false
                    camera = device
                    startPreview(device, size, characteristics)
                }
                override fun onDisconnected(device: CameraDevice) { if (ticket == generation) { opening = false; reportError() }; device.close(); if (camera === device) camera = null }
                override fun onError(device: CameraDevice, error: Int) { if (ticket == generation) { opening = false; reportError() }; device.close(); if (camera === device) camera = null }
            }, handler)
        } catch (_: Exception) {
            opening = false
            closeCamera()
            reportError()
        }
    }

    private fun startPreview(device: CameraDevice, size: Size, characteristics: CameraCharacteristics) {
        val surfaceTexture = texture.surfaceTexture ?: return
        surfaceTexture.setDefaultBufferSize(size.width, size.height)
        val target = Surface(surfaceTexture)
        surface = target
        try {
            val request = device.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW).apply {
                addTarget(target)
                set(CaptureRequest.CONTROL_MODE, CaptureRequest.CONTROL_MODE_AUTO)
            }
            device.createCaptureSession(listOf(target), object : CameraCaptureSession.StateCallback() {
                override fun onConfigured(configured: CameraCaptureSession) {
                    if (!active || camera !== device) { configured.close(); return }
                    session = configured
                    try {
                        configured.setRepeatingRequest(request.build(), null, handler)
                        reportFieldOfView(size, characteristics)
                    } catch (_: Exception) { configured.close(); reportError() }
                }
                override fun onConfigureFailed(configured: CameraCaptureSession) { configured.close(); reportError() }
            }, handler)
            texture.post {
                if (texture.width > 0 && texture.height > 0) {
                    val viewRatio = texture.width.toFloat() / texture.height
                    val cameraRatio = size.height.toFloat() / size.width
                    val transform = Matrix()
                    if (viewRatio > cameraRatio) transform.setScale(1f, viewRatio / cameraRatio, texture.width / 2f, texture.height / 2f)
                    else transform.setScale(cameraRatio / viewRatio, 1f, texture.width / 2f, texture.height / 2f)
                    texture.setTransform(transform)
                }
            }
        } catch (_: Exception) { closeCamera(); reportError() }
    }

    private fun reportError() {
        if (!active || id == NO_ID || !reactContext.hasActiveReactInstance()) return
        val event = Arguments.createMap().apply { putBoolean("error", true) }
        reactContext.getJSModule(RCTEventEmitter::class.java).receiveEvent(id, "topSkyCameraStatus", event)
    }

    private fun reportFieldOfView(size: Size, characteristics: CameraCharacteristics) {
        val sensorSize = characteristics.get(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE) ?: return
        val focalLength = characteristics.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS)?.firstOrNull() ?: return
        if (texture.width <= 0 || texture.height <= 0 || focalLength <= 0f) return
        val streamRatio = size.width.toDouble() / size.height
        val sensorHeight = minOf(sensorSize.height.toDouble(), sensorSize.width.toDouble() / streamRatio)
        val portraitStreamRatio = 1.0 / streamRatio
        val visibleFraction = minOf(1.0, (texture.width.toDouble() / texture.height) / portraitStreamRatio)
        val fov = Math.toDegrees(2 * kotlin.math.atan(sensorHeight * visibleFraction / (2 * focalLength)))
        val event = Arguments.createMap().apply { putDouble("horizontalFieldOfView", fov) }
        reactContext.getJSModule(RCTEventEmitter::class.java).receiveEvent(id, "topSkyCameraStatus", event)
    }

    private fun closeCamera() {
        generation++
        session?.close()
        session = null
        camera?.close()
        camera = null
        surface?.release()
        surface = null
        opening = false
    }
}
