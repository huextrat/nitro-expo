# @nitro-expo/expo-modules-core

## 0.1.0

### Minor Changes

- [#13](https://github.com/huextrat/nitro-expo/pull/13) [`08587d0`](https://github.com/huextrat/nitro-expo/commit/08587d02ce955d9c7c79225f09ef2cbf4c1597a4) Thanks [@huextrat](https://github.com/huextrat)! - expo-store-review works on iOS. `nitro-expo setup` now also patches `nitro-ui-bundler` so that it resolves platform files (`Module.ios.js`, `Module.android.js`, `Module.native.js`) as Metro does: some Expo packages keep their native bindings there. Apps set up with an earlier version: run `bunx nitro-expo setup` again to add the patch. `@nitro-expo/react-native` adds `Linking`.

- [`9a25d69`](https://github.com/huextrat/nitro-expo/commit/9a25d696ba52d7054839c97773e050ae212cd96c) Thanks [@huextrat](https://github.com/huextrat)! - First release: run Expo modules, unchanged, inside NitroUI apps. `nitro-expo setup` configures an app,
  `nitro-expo link` builds its Expo modules (Expo SDK 58) on iOS and Android.

- [#11](https://github.com/huextrat/nitro-expo/pull/11) [`79cacb9`](https://github.com/huextrat/nitro-expo/commit/79cacb951727692503d5fba5f00068c2712a5c95) Thanks [@huextrat](https://github.com/huextrat)! - Expo SDK 58 up to expo-modules-core 58.2.0: expo-modules-jsi is now built as a Swift package of its own, as upstream, which 58.2.0 needs on iOS. expo-constants and expo-sharing now work on iOS; `@nitro-expo/react-native` adds `AppState` and `NativeModules` for them, and `compatibility.json` can leave a module's iOS folders out (`iosExclude`).

### Patch Changes

- [#5](https://github.com/huextrat/nitro-expo/pull/5) [`d274225`](https://github.com/huextrat/nitro-expo/commit/d2742252316edebef9e19ef6380e11a41dcfa09b) Thanks [@huextrat](https://github.com/huextrat)! - Package pages on npm: a README for the three stand-in packages, the license file in every package, and links to the repository, the README and the issues.

## 0.1.0-beta.2

### Minor Changes

- [#11](https://github.com/huextrat/nitro-expo/pull/11) [`79cacb9`](https://github.com/huextrat/nitro-expo/commit/79cacb951727692503d5fba5f00068c2712a5c95) Thanks [@huextrat](https://github.com/huextrat)! - Expo SDK 58 up to expo-modules-core 58.2.0: expo-modules-jsi is now built as a Swift package of its own, as upstream, which 58.2.0 needs on iOS. expo-constants and expo-sharing now work on iOS; `@nitro-expo/react-native` adds `AppState` and `NativeModules` for them, and `compatibility.json` can leave a module's iOS folders out (`iosExclude`). expo-store-review is listed as unsupported: NitroUI's bundler does not resolve its `.native.js` file.

### Patch Changes

- [#7](https://github.com/huextrat/nitro-expo/pull/7) [`3022386`](https://github.com/huextrat/nitro-expo/commit/30223860b31008ea74b2509b1723f2c07bc383f3) Thanks [@huextrat](https://github.com/huextrat)! - Install command on the npm package pages: `bunx nitro-expo setup`. Until the first stable release, the newest beta is published under the `latest` tag.

## 0.1.0-beta.1

### Patch Changes

- [#5](https://github.com/huextrat/nitro-expo/pull/5) [`d274225`](https://github.com/huextrat/nitro-expo/commit/d2742252316edebef9e19ef6380e11a41dcfa09b) Thanks [@huextrat](https://github.com/huextrat)! - Package pages on npm: a README for the three stand-in packages, the license file in every package, and links to the repository, the README and the issues.

## 0.1.0-beta.0

### Minor Changes

- [`9a25d69`](https://github.com/huextrat/nitro-expo/commit/9a25d696ba52d7054839c97773e050ae212cd96c) Thanks [@huextrat](https://github.com/huextrat)! - First release: run Expo modules, unchanged, inside NitroUI apps. `nitro-expo setup` configures an app,
  `nitro-expo link` builds its Expo modules (Expo SDK 58) on iOS and Android.
