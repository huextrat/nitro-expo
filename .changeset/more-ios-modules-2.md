---
'nitro-expo': minor
'@nitro-expo/expo': minor
'@nitro-expo/expo-modules-core': minor
'@nitro-expo/react-native': minor
---

13 more Expo modules work on iOS: expo-brightness, expo-cellular, expo-document-picker, expo-local-authentication, expo-mail-composer, expo-network, expo-print, expo-screen-capture, expo-secure-store, expo-sensors, expo-sms, expo-speech and expo-video-thumbnails. `@nitro-expo/expo-modules-core` adds `createPermissionHook` (Expo's own implementation), which their `usePermissions` hooks use. expo-image-manipulator is listed as unsupported on iOS: it needs a third-party CocoaPods dependency, which nitro-expo does not add yet.
