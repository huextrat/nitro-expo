---
'nitro-expo': minor
'@nitro-expo/expo': minor
'@nitro-expo/expo-modules-core': minor
'@nitro-expo/react-native': minor
---

expo-web-browser, expo-image-picker and expo-tracking-transparency work on iOS. The React stand-in adds `RCTErrorWithMessage` and `RCTFatal`, and `@nitro-expo/react-native` adds `processColor` and `Linking.addEventListener`. expo-sqlite is listed as unsupported for now (own SQLite build on iOS, own CMake build on Android, expo-asset).
