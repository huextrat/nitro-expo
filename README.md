<div align="center">

# nitro-expo

**Use Expo modules in [NitroUI](https://nitro-ui.com) apps.**<br>
Same imports, same APIs, unchanged module code, on iOS and Android.

[![npm](https://img.shields.io/npm/v/nitro-expo?label=npm&color=cb3837)](https://www.npmjs.com/package/nitro-expo)
[![CI](https://github.com/huextrat/nitro-expo/actions/workflows/ci.yml/badge.svg)](https://github.com/huextrat/nitro-expo/actions/workflows/ci.yml)
[![Expo SDK](https://img.shields.io/badge/Expo%20SDK-58-000020)](#compatibility)
[![NitroUI](https://img.shields.io/badge/NitroUI-0.2%20%7C%200.3-ff5a1f)](https://nitro-ui.com)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

</div>

```tsx
import * as Haptics from 'expo-haptics'

await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy) // in a NitroUI app
```

> [!NOTE]
> Works on iOS and Android, in Debug and Release builds. Native views are not supported.

## Highlights

- 🧩 **Your Expo modules, unchanged.** nitro-expo compiles Expo's published code; nothing is forked or rewritten.
- ⚡️ **Expo's performance.** Calls cost the same as in an Expo app, and modern Expo modules are as fast as
  Nitro modules for synchronous calls ([benchmark](#performance)).
- 🛠️ **One command to set up.** `nitro-expo setup` configures the app; module detection is automatic.
- 🔍 **Clear about what works.** Every module is listed per platform below, and the build prints why a module
  is skipped.

## Compatibility

<!-- compatibility-table:start -->
| Module | Tested version | iOS | Android | Notes |
|---|---|:---:|:---:|---|
| [expo-application](https://docs.expo.dev/versions/latest/sdk/application/) | 58.1.2 | ✅ | ✅ |  |
| [expo-haptics](https://docs.expo.dev/versions/latest/sdk/haptics/) | 58.0.8 | ✅ | ✅ |  |
| [expo-battery](https://docs.expo.dev/versions/latest/sdk/battery/) | 58.0.4 | ✅ | ❌ | **Android:** Not on Expo Modules v2 on npm yet (already migrated in Expo's repository). |
| [expo-brightness](https://docs.expo.dev/versions/latest/sdk/brightness/) | 58.0.3 | ✅ | ❌ | **Android:** Legacy Android API. |
| [expo-cellular](https://docs.expo.dev/versions/latest/sdk/cellular/) | 58.0.4 | ✅ | ❌ | **Android:** Legacy Android API. |
| [expo-clipboard](https://docs.expo.dev/versions/latest/sdk/clipboard/) | 58.0.4 | ✅ | ❌ | **iOS:** No `ClipboardPasteButton` (native view).<br>**Android:** Not on Expo Modules v2 on npm yet (already migrated in Expo's repository). |
| [expo-constants](https://docs.expo.dev/versions/latest/sdk/constants/) | 58.0.16 | ✅ | ❌ | **iOS:** `expoConfig` and `manifest` are empty: NitroUI apps have no Expo app config.<br>**Android:** Legacy Android API. |
| [expo-crypto](https://docs.expo.dev/versions/latest/sdk/crypto/) | 58.0.9 | ✅ | ❌ | **Android:** Mixes Expo Modules v2 with the legacy Android API (AES). |
| [expo-device](https://docs.expo.dev/versions/latest/sdk/device/) | 58.0.5 | ✅ | ❌ | **Android:** Not on Expo Modules v2 on npm yet (already migrated in Expo's repository). |
| [expo-document-picker](https://docs.expo.dev/versions/latest/sdk/document-picker/) | 58.0.5 | ✅ | ❌ | **Android:** Legacy Android API. |
| [expo-image-picker](https://docs.expo.dev/versions/latest/sdk/image-picker/) | 58.0.10 | ✅ | ❌ | **iOS:** Needs `NSPhotoLibraryUsageDescription`, and `NSCameraUsageDescription` / `NSMicrophoneUsageDescription` for the camera, in Info.plist.<br>**Android:** Legacy Android API. |
| [expo-keep-awake](https://docs.expo.dev/versions/latest/sdk/keep-awake/) | 58.0.4 | ✅ | ❌ | **Android:** Not on Expo Modules v2 on npm yet (already migrated in Expo's repository). |
| [expo-local-authentication](https://docs.expo.dev/versions/latest/sdk/local-authentication/) | 58.0.3 | ✅ | ❌ | **iOS:** Face ID needs `NSFaceIDUsageDescription` in Info.plist.<br>**Android:** Legacy Android API. |
| [expo-mail-composer](https://docs.expo.dev/versions/latest/sdk/mail-composer/) | 58.0.4 | ✅ | ❌ | **Android:** Legacy Android API. |
| [expo-network](https://docs.expo.dev/versions/latest/sdk/network/) | 58.0.6 | ✅ | ❌ | **Android:** Legacy Android API. |
| [expo-print](https://docs.expo.dev/versions/latest/sdk/print/) | 58.0.9 | ✅ | ❌ | **Android:** Legacy Android API. |
| [expo-screen-capture](https://docs.expo.dev/versions/latest/sdk/screen-capture/) | 58.0.6 | ✅ | ❌ | **Android:** Legacy Android API. |
| [expo-secure-store](https://docs.expo.dev/versions/latest/sdk/secure-store/) | 58.0.3 | ✅ | ❌ | **iOS:** The keychain needs a signed build: on the simulator, sign to run locally (`CODE_SIGN_IDENTITY=-`).<br>**Android:** Legacy Android API. |
| [expo-sensors](https://docs.expo.dev/versions/latest/sdk/sensors/) | 58.0.5 | ✅ | ❌ | **Android:** Legacy Android API. |
| [expo-sharing](https://docs.expo.dev/versions/latest/sdk/sharing/) | 58.0.24 | ✅ | ❌ | **iOS:** No incoming shares (`useIncomingShare`): they need Expo's share extension setup.<br>**Android:** Not on Expo Modules v2 on npm yet (already migrated in Expo's repository). |
| [expo-sms](https://docs.expo.dev/versions/latest/sdk/sms/) | 58.0.3 | ✅ | ❌ | **Android:** Legacy Android API. |
| [expo-speech](https://docs.expo.dev/versions/latest/sdk/speech/) | 58.0.4 | ✅ | ❌ | **Android:** Legacy Android API. |
| [expo-store-review](https://docs.expo.dev/versions/latest/sdk/storereview/) | 58.0.3 | ✅ | ❌ | **iOS:** storeUrl() is null: NitroUI apps have no Expo app config.<br>**Android:** Legacy Android API. |
| [expo-tracking-transparency](https://docs.expo.dev/versions/latest/sdk/tracking-transparency/) | 58.1.0 | ✅ | ❌ | **iOS:** Needs `NSUserTrackingUsageDescription` in Info.plist.<br>**Android:** Legacy Android API. |
| [expo-video-thumbnails](https://docs.expo.dev/versions/latest/sdk/video-thumbnails/) | 58.0.3 | ✅ | ❌ | **Android:** Legacy Android API. |
| [expo-web-browser](https://docs.expo.dev/versions/latest/sdk/web-browser/) | 58.1.0 | ✅ | ❌ | **Android:** Legacy Android API. |
| [expo-image-manipulator](https://docs.expo.dev/versions/latest/sdk/image-manipulator/) | — | ❌ | ❌ | **iOS:** Depends on SDWebImageWebPCoder, a CocoaPods dependency: nitro-expo does not add third-party iOS dependencies yet.<br>**Android:** Legacy Android API. |
| [expo-localization](https://docs.expo.dev/versions/latest/sdk/localization/) | — | ❌ | ❌ | **iOS:** Imports React Native `RCTI18nUtil` (right-to-left layout).<br>**Android:** Legacy Android API. |
| [expo-notifications](https://docs.expo.dev/versions/latest/sdk/notifications/) | — | ❌ | ❌ | **iOS:** App delegate hooks, permissions, task manager.<br>**Android:** Legacy Android API, Firebase services. |
| [expo-sqlite](https://docs.expo.dev/versions/latest/sdk/sqlite/) | — | ❌ | ❌ | **iOS:** Compiles its own SQLite (C sources, build flags from its podspec), and its JS imports expo-asset: neither is supported yet.<br>**Android:** Expo Modules v2, but builds its own native library with CMake, which nitro-expo does not run for modules yet; its JS imports expo-asset. |

✅ supported and verified · 🟡 not tested yet · ❌ not supported. Expo SDK 58
(expo-modules-core 58.2.0). Generated from
[`compatibility.json`](packages/nitro-expo/compatibility.json), which also decides what `nitro-expo link` builds.
<!-- compatibility-table:end -->

<details>
<summary><b>Why do most modules not work on Android yet?</b></summary>

<br>

Expo is moving its Android modules to a new runtime, *Expo Modules v2*, which runs without React Native, and
nitro-expo hosts that runtime. Modules whose npm release still uses the previous Android API depend on React
Native internals and cannot run in a NitroUI app. Expo has already migrated several of them in its repository
(clipboard, device, battery, keep-awake, sharing); they will work once Expo publishes those versions. iOS has no
such split: both Expo module styles work.

</details>

## Getting started

**1. Set up your NitroUI app** (created with `bunx create-nitro-ui`), from its root:

```bash
bunx nitro-expo setup
```

**2. Add Expo modules**, with versions from the Expo SDK 58 release (see the table):

```bash
bun add expo-haptics@58.0.7
```

**3. Build and run as usual** (`bun run ios`, `bun run android`) and import the modules as in any Expo app.

That's it. `bun install` now prepares the Expo modules before NitroUI's own step, and prints what it did:

```
expo-haptics
  iOS:     linked
  Android: linked
expo-device
  iOS:     linked
  Android: skipped (unsupported): Not on Expo Modules v2 on npm yet (...)
```

<details>
<summary><b>What does <code>nitro-expo setup</code> change?</b></summary>

<br>

It only adds what is missing, prints every change, and stops if your app depends on the real `expo` or
`react-native`.

| Change | Why |
|---|---|
| Adds `nitro-expo`, and three small packages under the names `expo`, `expo-modules-core` and `react-native` | Expo module packages import those names; in a NitroUI app they resolve to stand-ins backed by NitroUI |
| `postinstall`: `nitro-expo link && nitro-ui prepare` | Prepares the native build from your Expo modules before NitroUI's own step |
| `bunfig.toml`: `[install] peer = false` | Expo packages list React Native as a peer dependency; it must never be installed |
| iOS deployment target 16.4, plus a one-line patch of `nitro-ui-cli` | Expo's Swift code needs iOS 16.4; NitroUI generates its app package for iOS 16.0 |
| A small patch of `nitro-ui-bundler` | Resolves platform files (`Module.ios.js`, `Module.native.js`) as Metro does: some Expo packages keep their native bindings there |
| `import 'nitro-expo/install'` as the first line of `src/index.tsx` | Starts Expo's runtime before any Expo module loads |

</details>

<details>
<summary><b>Choosing modules</b></summary>

<br>

`nitro-expo link` builds every Expo module in your dependencies that is supported on the platform, and tries
the ones the table does not list. To try a module on a platform where the table does not support it yet (for
example after Expo publishes a migrated version), or to leave one out:

```json
"nitroExpo": { "include": ["expo-clipboard"], "exclude": ["expo-crypto"] }
```

Your own local Expo modules are built too, as long as they use the iOS module API and, on Android, Expo
Modules v2.

Importing a module that is not built for the current platform throws, as in Expo when a native module is
missing. Load such modules only where they work, for example `await import('expo-device')` behind a
`Platform.OS` check.

</details>

### Requirements

| | |
|---|---|
| NitroUI | 0.2 or 0.3 (see [Versions](#versions)), with Bun |
| Expo modules | SDK 58 releases |
| iOS | 16.4 or later (set by `setup`), Xcode 27 |
| Android | JDK 17 and NDK 29.0.14206865, as NitroUI requires |

### Versions

Which NitroUI and Expo releases each nitro-expo release works with. `setup` patches NitroUI for its exact
version, so a NitroUI version that is not listed needs a newer nitro-expo.

| nitro-expo | NitroUI | Expo SDK | expo-modules-core |
|---|---|---|---|
| 0.2 | 0.2, 0.3 | 58 | 58.2.0 |
| 0.1 | 0.2 | 58 | 58.2.0 |

### Upgrading NitroUI

1. Move the `nitro-ui-*` packages to the new version, as NitroUI's own upgrade steps say
   (`bun run nitro-ui upgrade`).
2. Run `bunx nitro-expo@latest setup` again: it replaces the NitroUI patches with the ones for the new version.
3. Run `bun install`, then `bun run nitro-ui prepare --clean` (the native build state of the previous version
   breaks the Android build), and build.

## How it works

nitro-expo does not reimplement Expo. It compiles Expo's published native code against NitroUI's Hermes engine
and only replaces the parts that belong to React Native.

```mermaid
flowchart LR
  app["Your NitroUI app<br/><code>import 'expo-haptics'</code>"] --> js["JS stand-ins<br/>expo · expo-modules-core · react-native"]
  js --> host["nitro-expo host"]
  host -->|iOS: AppContext.setRuntime| ios["expo-modules-core + expo-modules-jsi<br/>compiled from source"]
  host -->|Android: AttachedRuntime| android["Expo Modules v2<br/>from Maven Central"]
  ios --> modules["Expo modules<br/>unchanged"]
  android --> modules
  hermes[("NitroUI's Hermes")] -.-> host
```

- **iOS:** `expo-modules-core` and `expo-modules-jsi` are built with Swift Package Manager. A small host hands
  NitroUI's JavaScript runtime to Expo through its public `AppContext.setRuntime` API. About 25 React Native
  symbols get inert stand-ins, and 5 files tied to React Native views are replaced.
- **Android:** Expo Modules v2, which Expo publishes on Maven Central and designed to run without React Native,
  is attached to NitroUI's runtime through its public `AttachedRuntime` API.
- **JavaScript:** three small packages answer to `expo`, `expo-modules-core` and `react-native`, with the parts
  of their APIs that Expo module packages use.

Every deviation from Expo is declared in a JSON file with its reason, so a new Expo release is a recompile in
which the compiler lists what changed. The details are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Performance

Release builds ([details](docs/PERFORMANCE.md), [benchmark](bench/README.md)):

| Call | nitro-expo | Expo app (React Native) | Nitro module |
|---|:---:|:---:|:---:|
| Synchronous, iOS | 27 ns | 25 ns | 33 ns |
| Synchronous, Android | 43 ns | 56 ns | 55 ns |
| Async, iOS | 3.0 µs | 3.2 µs | 0.3 µs ¹ |
| Async, Android | 2.3 µs | 2.6 µs | 1.1 µs ¹ |
| Expo runtime start-up | 13 ms (iOS) · 4.5 ms (Android) | in React Native's start-up | — |

¹ A Nitro promise that is already resolved. For async work that runs on another thread, Expo modules are as
fast as Nitro.

## Known limitations

- No native views (Expo `requireNativeView` components): importing a module that declares one works,
  rendering the view logs a warning and renders nothing.
- Android supports only modules published with Expo Modules v2 (see the table).
- Modules that need a third-party CocoaPods dependency (expo-image-manipulator) or compile their own C/C++
  (expo-sqlite) are not built yet.
- NitroUI itself needs R8 keep rules for minified Android release builds (see
  [example/android/app/proguard-rules.pro](example/android/app/proguard-rules.pro)); nitro-expo ships its own.

## Repository

| | |
|---|---|
| [`packages/nitro-expo`](packages/nitro-expo) | the NitroUI module, the native layer and the CLI |
| [`packages/*-shim`](packages) | the JS stand-ins for `expo`, `expo-modules-core` and `react-native` |
| [`example/`](example) | a NitroUI app that calls every supported module |
| [`bench/`](bench) | the Release benchmark |
| [`docs/`](docs) | [architecture](docs/ARCHITECTURE.md) and [performance](docs/PERFORMANCE.md) |

To try unreleased changes in your app, pack the packages and point `setup` at them:

```bash
for p in packages/*; do (cd "$p" && bun pm pack --destination ../../dist); done
cd /path/to/your-nitro-ui-app && bunx /path/to/nitro-expo/packages/nitro-expo/cli/index.ts setup --source /path/to/nitro-expo/dist
```

## Contributing

Contributions are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains the layout, how to add a module and how
to move to a new Expo release; [RELEASING.md](RELEASING.md) explains versions, betas and release candidates.

## License

MIT. Expo, React Native and NitroUI are MIT licensed as well; keep their notices in binary distributions.
