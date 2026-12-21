# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Preserve Capacitor plugin classes and bridge
-keep public class * extends com.getcapacitor.Plugin
-keep public class * extends com.getcapacitor.Bridge
-keep public class com.getcapacitor.** { *; }

# Preserve SQLite and Biometric plugins
-keep class com.getcapacitor.community.database.sqlite.** { *; }
-keep class com.capgo.nativebiometric.** { *; }

# Preserve Javascript Interfaces
-keepattributes JavascriptInterface
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Suppress warnings for compile-only Tink JSR-305 annotations not bundled at runtime
-dontwarn javax.annotation.Nullable
-dontwarn javax.annotation.concurrent.GuardedBy
