# nitro-expo's own R8 rules, applied to the app as consumer rules of NitroUI's :runtime (nitro-ui.gradle).
# Expo's rules for Expo Modules v2 come from expo-modules-core/android/proguard-rules.pro, used unchanged.

# Called from C++ (android/src/main/cpp/ExpoHostAndroid.cpp) by class and method name.
-keep class com.margelo.nitro.nitroexpo.NitroExpoHost {
  public static *** install(long, long);
  public static *** detach(long);
}
# JNI looks up Java_com_margelo_nitro_nitroexpo_NitroJSScheduler_nativePost by class name.
-keepclasseswithmembernames class com.margelo.nitro.nitroexpo.NitroJSScheduler {
  native <methods>;
}

# Expo's rules keep all of io.github.expo.modules.v2, including its React Native entry points
# (ReactRuntime.attach), which nitro-expo never calls. They name this React Native class, which the
# React Native stand-ins (shims/react) deliberately leave out.
-dontwarn com.facebook.react.bridge.JavaScriptContextHolder
