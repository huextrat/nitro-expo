---
'nitro-expo': minor
'@nitro-expo/expo': minor
'@nitro-expo/expo-modules-core': minor
'@nitro-expo/react-native': minor
---

expo-store-review works on iOS. `nitro-expo setup` now also patches `nitro-ui-bundler` so that it resolves platform files (`Module.ios.js`, `Module.android.js`, `Module.native.js`) as Metro does: some Expo packages keep their native bindings there. Apps set up with an earlier version: run `bunx nitro-expo setup` again to add the patch. `@nitro-expo/react-native` adds `Linking`.
