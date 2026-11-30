-keepattributes *Annotation*,JavascriptInterface
-keep class com.panelbazaar.bd.MainActivity$AndroidBridge {
    *;
}
-keepclassmembers class com.panelbazaar.bd.MainActivity$AndroidBridge {
    @android.webkit.JavascriptInterface <methods>;
}
