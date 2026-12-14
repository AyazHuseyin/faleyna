package com.faleyna

import android.content.Context
import android.Manifest
import android.content.pm.PackageManager
import android.hardware.GeomagneticField
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.LocationManager
import android.location.Location
import android.location.LocationListener
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.util.concurrent.atomic.AtomicBoolean

/** Device-to-magnetic-east/north/up rotation matrix for the sky view. */
class SkyOrientationModule(private val context: ReactApplicationContext) :
    ReactContextBaseJavaModule(context), SensorEventListener {
    private val sensors = context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
    private var listening = false

    override fun getName() = "SkyOrientation"

    @ReactMethod
    fun start(promise: Promise) {
        val sensor = sensors.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
        if (sensor == null) {
            promise.resolve(false)
            return
        }
        if (!listening) {
            listening = sensors.registerListener(this, sensor, SensorManager.SENSOR_DELAY_UI)
        }
        promise.resolve(listening)
    }

    @ReactMethod
    fun stop() {
        sensors.unregisterListener(this)
        listening = false
    }

    @ReactMethod
    fun currentLocation(promise: Promise) {
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            promise.resolve(null)
            return
        }
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        val handler = Handler(Looper.getMainLooper())
        val finished = AtomicBoolean(false)
        handler.post {
            val providers = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)
                .filter { manager.isProviderEnabled(it) }
            if (providers.isEmpty()) {
                promise.resolve(null)
                return@post
            }
            lateinit var listener: LocationListener
            fun finish(location: Location?) {
                if (!finished.compareAndSet(false, true)) return
                try { manager.removeUpdates(listener) } catch (_: SecurityException) { }
                if (location == null) {
                    promise.resolve(null)
                    return
                }
                val field = GeomagneticField(location.latitude.toFloat(), location.longitude.toFloat(),
                    location.altitude.toFloat(), System.currentTimeMillis())
                promise.resolve(Arguments.createMap().apply {
                    putDouble("latitude", location.latitude)
                    putDouble("longitude", location.longitude)
                    putDouble("declination", field.declination.toDouble())
                })
            }
            listener = object : LocationListener {
                override fun onLocationChanged(location: Location) = finish(location)
            }
            try {
                val recent = providers.mapNotNull { manager.getLastKnownLocation(it) }
                    .filter { System.currentTimeMillis() - it.time in 0L..120_000L }
                    .maxByOrNull { it.time }
                if (recent != null) {
                    finish(recent)
                } else {
                    var requested = false
                    for (provider in providers) {
                        try {
                            manager.requestLocationUpdates(provider, 0L, 0f, listener, Looper.getMainLooper())
                            requested = true
                        } catch (_: SecurityException) { }
                    }
                    if (requested) handler.postDelayed({ finish(null) }, 15000) else finish(null)
                }
            } catch (_: SecurityException) {
                finish(null)
            }
        }
    }

    // React Native's event emitter expects these methods on native event sources.
    @ReactMethod fun addListener(eventName: String) = Unit
    @ReactMethod fun removeListeners(count: Int) = Unit

    override fun onSensorChanged(event: SensorEvent) {
        if (!listening || !context.hasActiveReactInstance()) return
        val rotation = FloatArray(9)
        SensorManager.getRotationMatrixFromVector(rotation, event.values)
        val matrix = Arguments.createArray()
        rotation.forEach { matrix.pushDouble(it.toDouble()) }
        val payload = Arguments.createMap().apply {
            putArray("matrix", matrix)
            putInt("accuracy", event.accuracy)
        }
        context.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("skyOrientation", payload)
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

    override fun invalidate() {
        stop()
        super.invalidate()
    }
}
