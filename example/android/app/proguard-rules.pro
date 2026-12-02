# Test workaround for NitroUI 0.2.0, whose classes R8 must keep (it registers JNI natives by name with
# fbjni and ships no consumer rules). nitro-expo is excluded on purpose: its own rules must suffice.
-keep class !com.margelo.nitro.nitroexpo.**, com.margelo.** { *; }
-keep class com.facebook.jni.** { *; }
# kotlinx-serialization is compileOnly in nitro-ui-runtime (optional AnyJSON helpers).
-dontwarn kotlinx.serialization.**
