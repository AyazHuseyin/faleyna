# React Native / Hermes / New Architecture
-keep class com.faleyna.** { *; }
-keep class com.facebook.react.** { *; }
-keep class com.facebook.hermes.** { *; }
-keep class com.facebook.jni.** { *; }
-dontwarn com.facebook.react.**
-dontwarn com.facebook.soloader.**

# RevenueCat Purchases
-keep class com.revenuecat.purchases.** { *; }
-dontwarn com.revenuecat.purchases.**

# Google Play Services / Sign-In / AdMob / Firebase
-keep class com.google.android.gms.** { *; }
-keep class com.google.firebase.** { *; }
-dontwarn com.google.android.gms.**
-dontwarn com.google.firebase.**

# Lottie / OkHttp / Retrofit common reflection keeps
-keep class com.airbnb.lottie.** { *; }
-dontwarn okhttp3.**
-dontwarn okio.**
