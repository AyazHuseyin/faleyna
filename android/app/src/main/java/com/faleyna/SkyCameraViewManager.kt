package com.faleyna

import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext

class SkyCameraViewManager : SimpleViewManager<SkyCameraView>() {
    override fun getName() = "SkyCameraView"
    override fun createViewInstance(reactContext: ThemedReactContext) = SkyCameraView(reactContext)
    override fun getExportedCustomDirectEventTypeConstants(): Map<String, Any> =
        mapOf("topSkyCameraStatus" to mapOf("registrationName" to "onCameraStatus"))
}
