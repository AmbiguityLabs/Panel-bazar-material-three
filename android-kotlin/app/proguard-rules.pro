-keepattributes *Annotation*,JavascriptInterface
-keep class com.panelbazaar.bd.MainActivity$AndroidBridge {
    *;
}
-keepclassmembers class com.panelbazaar.bd.MainActivity$AndroidBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.panelbazaar.bd.LoadingScreen {
    *;
}
-keep class com.google.android.material.theme.MaterialComponentsViewInflater {
    *;
}
