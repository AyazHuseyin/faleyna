package com.faleyna

import android.content.Intent
import android.graphics.Rect
import android.os.Bundle
import android.view.View
import android.widget.EditText
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

class MainActivity : ReactActivity() {

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val content = findViewById<View>(android.R.id.content)
    val location = IntArray(2)
    val basePadding = content.paddingBottom
    var lastIme = 0
    content.viewTreeObserver.addOnGlobalLayoutListener {
      val insets = ViewCompat.getRootWindowInsets(content) ?: return@addOnGlobalLayoutListener
      val ime = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
      content.getLocationInWindow(location)
      // adjustResize may already cover all or part of the IME on this device.
      val overlap = if (ime > 0) {
        (location[1] + content.height - (window.decorView.height - ime)).coerceIn(0, ime)
      } else 0
      if (content.paddingBottom != basePadding + overlap) {
        content.setPadding(content.paddingLeft, content.paddingTop, content.paddingRight, basePadding + overlap)
      }
      if (ime > 0 && ime != lastIme) {
        (currentFocus as? EditText)?.let { field ->
          field.post { if (field.hasFocus()) {
            val cursor = Rect()
            field.getFocusedRect(cursor)
            field.requestRectangleOnScreen(cursor, true)
          } }
        }
      }
      lastIme = ime
    }
  }

  override fun getMainComponentName(): String = "faleyna"

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
  }

  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)
}
