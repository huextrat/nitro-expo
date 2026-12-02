---
'nitro-expo': minor
'@nitro-expo/expo': minor
'@nitro-expo/expo-modules-core': minor
'@nitro-expo/react-native': minor
---

Expo SDK 58 up to expo-modules-core 58.2.0: expo-modules-jsi is now built as a Swift package of its own, as upstream, which 58.2.0 needs on iOS. expo-constants and expo-sharing now work on iOS; `@nitro-expo/react-native` adds `AppState` and `NativeModules` for them, and `compatibility.json` can leave a module's iOS folders out (`iosExclude`). expo-store-review is listed as unsupported: NitroUI's bundler does not resolve its `.native.js` file.
