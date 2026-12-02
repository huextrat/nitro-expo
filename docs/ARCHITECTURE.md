# Architecture

How nitro-expo runs Expo modules inside a NitroUI app, and why each piece is there. For how to use it, see the
[README](../README.md); for how to change it, see [CONTRIBUTING.md](../CONTRIBUTING.md).

## The approach: host Expo, do not rewrite it

nitro-expo compiles Expo's **published** sources unchanged (`expo-modules-core`, `expo-modules-jsi`, the Expo
Modules v2 runtime on Android, and each module) against NitroUI's Hermes, and supplies only what React Native
would otherwise provide:

- a host that hands NitroUI's JS runtime to Expo through Expo's public APIs;
- inert stand-ins for the React Native types that Expo's code names;
- three JS packages that answer to `expo`, `expo-modules-core` and `react-native`.

The alternatives (forking `expo-modules-core`, reimplementing Expo's module DSL on Nitro, generating Nitro specs
from Expo modules, or porting modules one by one) all duplicate Expo logic that then has to follow every Expo
release. Hosting keeps the duplicated surface small: about 1,500 hand-written lines on iOS and 450 on Android,
against roughly 270 Expo source files on iOS and Expo's whole v2 runtime on Android, which are used as published.

## Start-up

```
JS   import 'nitro-expo/install'  ──►  new ExpoHost().install()              raw JSI method (C++)
                                         │  jsi::Runtime& + Nitro Dispatcher
                                         ▼
     iOS      nitroExpoInstall (Swift)       AppContext(config:).useModulesProvider(generated)
                                             .setRuntime(runtime, scheduler:, dispatch:)
     Android  nitroExpoInstall (C++/JNI)     NitroExpoHost.install → AttachedRuntime(…)
                                         │
                                         ▼  Expo installs globalThis.expo.modules
JS   import * as Haptics from 'expo-haptics'  ──►  globalThis.expo.modules.ExpoHaptics
```

- NitroUI has no "runtime created" hook, so the app imports `nitro-expo/install` first (`nitro-expo setup`
  adds the import to the entry file).
- `install` is a raw JSI method of a C++ HybridObject (`cpp/HybridExpoHost.cpp`): it is the only place where a
  NitroUI module receives the `jsi::Runtime&`. It also captures the runtime's Nitro `Dispatcher`, which is how
  Expo schedules work back on the JS thread.
- Installing takes about 12 ms on iOS and 4.5 ms on Android ([PERFORMANCE.md](PERFORMANCE.md)).

## iOS

### Build

NitroUI builds modules with Swift Package Manager. `nitro-expo link` generates the manifests from templates
(`Package.template.swift`, `expo/ExpoModulesCoreHeaders/Package.template.swift`,
`expo/ExpoModulesJSI/Package.template.swift`); the Expo sources stay in
`node_modules` and are reached through symbolic links.

- **Mixed Swift and Objective-C.** `expo-modules-core` is one Swift/Objective-C module, which SwiftPM does not
  allow. It becomes two targets: an Objective-C target whose `module.modulemap` declares `ExpoModulesCore`, and
  a Swift target that imports it with `-import-underlying-module`. Modules with Objective-C sources
  (expo-application, for example) get the same treatment from their `spm.config.json`.
- **Module targets are generated.** Expo changed the contract of its modules' `Package.swift` within SDK 58, so
  the layer never uses them: it creates one target per module from `expo-module.config.json` and the module's
  `ios/` sources.
- **C++ interop everywhere.** Everything is built from source with C++ interop, as NitroUI modules are. Building
  `expo-modules-core` with library evolution instead crashes Swift 6.4.2 on `AsyncFunctionDefinition.swift`.
- **iOS 16.4.** C++ reference types imported into Swift need the iOS 16.4 runtime, while `nitro-ui-cli` 0.2.0
  hard-codes iOS 16 for the app package: `setup` applies a one-line patch (`patches/nitro-ui-cli@<version>.patch`)
  and raises the app's deployment target.
- **Two packages, as upstream.** `expo-modules-jsi` is its own SwiftPM package (`expo/ExpoModulesJSI`), next to
  the core package: Swift scopes `@retroactive` conformances by package, and `expo-modules-core` 58.2 declares
  some on `expo-modules-jsi` protocols.
- **Third-party dependencies and native code of its own.** On Android, `link` adds the Maven dependencies a
  module declares. Not supported yet, so such a module is listed as unsupported: CocoaPods dependencies on iOS
  (`s.dependency` in a podspec: expo-image-manipulator needs SDWebImageWebPCoder), and modules that compile
  their own C or C++ with their own build flags or CMake (expo-sqlite).
- **UIKit imports.** CocoaPods would generate an umbrella header that imports UIKit; some Expo files rely on it,
  so module targets add `-import-module UIKit`.

### Boundary with React Native

| Expo piece | What it expects from React Native | What nitro-expo does |
|---|---|---|
| `expo-modules-jsi` (Swift ↔ JSI) | nothing but `jsi.h` and a scheduler function pointer | compiled as is against NitroUI's `HermesJSI` |
| JSI version detection (`IRuntimeCompat.h`) | infers the JSI API level from the React Native version | a `cxxreact/ReactNativeVersion.h` header that declares the matching level |
| `jsi.apinotes` | keyed on the `jsi` Clang module | the same notes, renamed for `HermesJSI` |
| `JavaScriptActor.checkIsolated()` | Debug assertion on the name of React Native's JS thread | NitroUI runs JS on the main thread, so this one target builds with `-assert-config Release`, as Expo's Release builds do |
| `expo-modules-core`, Swift | about 25 symbols from `React` (`RCTBridge`, `RCTHost`...) | a stand-in `React` module with inert implementations (`shims/React`) |
| `expo-modules-core`, Objective-C/C++ | `RCTLog`, `RCTBridge`, `CallInvoker`, `react::handleJSError` | interface stand-ins; `handleJSError` logs with `console.error` |
| 5 React Native-bound `.mm` files | `RCTHost`, Fabric views, TurboModule helpers | small replacements (`overlay/objc`) that reject what is not supported (native views) |
| Duplicate `expo::getTypedArrayKindForName` | two dynamic frameworks upstream; one static binary here | the unused copy is not compiled (`core-sources.json`) |

Which core files are compiled, and why each exclusion exists, is in `expo/ExpoModulesCoreHeaders/core-sources.json`.
The Objective-C headers exposed to Swift are in `umbrella.json`.

### Host and lifecycle

- `ios/ExpoHost.swift` creates one `AppContext` per JS runtime and keeps no reference to it. Expo ties the
  context's lifetime to the runtime through a `NativeState` on `global.expo`, so a JS reload destroys the old
  context and `install` creates a new one.
- The generated modules provider is exposed as `@objc(ExpoModulesProvider)`. `AppContext` looks this class up
  by name; under any other name it scans every loaded framework, which cost 0.9 to 2.5 s at start-up.

### Scheduling

Expo schedules work on the JS thread through a `ScheduleFn`. Under NitroUI, JS runs on the main thread and
`Dispatcher::runAsync` posts to the main queue, then drains microtasks; going through it for every task cost
one main run loop turn per async call. `AppleScheduler` (`cpp/HybridExpoHost.cpp`) instead puts tasks in one
FIFO queue:

- scheduled **from the JS thread** (the usual case): drained by a JS microtask (`jsi::Runtime::queueMicrotask`),
  which NitroUI runs when the current JS entry ends;
- scheduled **from another thread**: one `runAsync` drain at a time, which runs everything queued;
- the same drain is a safety net for a task scheduled on the main thread outside any JS execution.

This brought async calls from 6.0 to 3.0 µs, on par with Expo under React Native. Expo's tasks now run before
timers and UI events that are already pending, like any JS promise chain, and the `priority` Expo passes is
ignored.

## Android

Expo Modules v2 is Expo's new Android runtime, published on Maven Central (`io.github.expo:expo-modules-v2-*`)
and designed to run without React Native: its C++ needs only `jsi.h`, and it exposes `AttachedRuntime` and a
`JSScheduler` interface. nitro-expo hosts that runtime only. Modules still published with the legacy Android API
(whose `AppContext` requires React Native's `ReactApplicationContext`) are skipped by `link`, and so are modules that mix
both.

| Piece | What Expo expects | What nitro-expo does (`android/`) |
|---|---|---|
| Runtime | `ReactRuntime.attach(reactContext, …)` | `NitroExpoHost.install` builds an `AttachedRuntime` from the runtime pointer that `install` receives |
| JS scheduler | `JSScheduler` (React Native's `ReactJSScheduler`) | `NitroJSScheduler`: posts through JNI to Nitro's `Dispatcher`, which drains microtasks |
| Android context and Activity | `ReactExpoContext` → `ReactApplicationContext` | 4 Java stand-ins (`shims/react`); the Activity comes from a NitroUI `activityInitializer` |
| `react-android` | a runtime dependency of the v2 artifacts | excluded: it would ship a second `libjsi.so` |
| Runtime C++ (shipped as sources) | a `CMakeLists.txt` that aliases React Native's `jsi` | `nitro-ui.cmake` builds `libexpo-modules-v2.so` against NitroUI's `jsi` |
| Kotlin compiler plugin | applied by Expo's Gradle plugin | added to `kotlinCompilerPluginClasspath` in the build for NitroUI's Kotlin version |
| `expo-modules-core` Kotlin files that modules import | `CodedException`, `ifNull`... | the few needed files, compiled unchanged (`core-sources.json`) |
| Module manifests, resources, Maven dependencies | merged by the React Native Gradle setup | `nitro-ui.gradle` adds them; `link` reads the dependencies from each module's `build.gradle` |
| R8 | Expo's consumer rules (`expo-modules-core/android/proguard-rules.pro`) | passed on unchanged, plus `proguard-rules.pro` for what the host's C++ calls by name |

**Reload.** The v2 runtime frees an unreachable `AttachedRuntime` from a `Cleaner` thread, which after a reload
would free JSI values of a destroyed runtime. The host sets a `NativeState` on `global.__nitroExpo` whose
destructor closes the `AttachedRuntime` when the runtime is destroyed (`src/main/cpp/ExpoHostAndroid.cpp`). The
destructor runs off the main thread, so it attaches to the JVM and uses a class resolved at install time.

**Module names** in logs and diagnostics are read from `expo.modules`, not from Kotlin class names, which R8
renames.

## JavaScript

Expo module packages import `expo-modules-core` (and sometimes `expo` or `react-native`), whose real JS pulls in
React Native. `setup` installs three small packages under those names, as npm aliases:

- `@nitro-expo/expo-modules-core`: the public API module packages use (`requireNativeModule`, `EventEmitter`,
  `NativeModule`, `CodedError`...), backed by `globalThis.expo`;
- `@nitro-expo/expo`: re-exports the previous one;
- `@nitro-expo/react-native`: only what supported modules import: `Platform` and `Linking` (from
  `nitro-ui-core`; NitroUI reports no incoming URLs), `processColor` (React Native's 0xAARRGGBB numbers, which
  Expo's native color conversion reads), an `AppState` that is always active and an empty `NativeModules`.
  Anything else fails at bundle time, on purpose.

NitroUI's bundler has no aliases, so plain Node resolution does the substitution. It does not resolve platform
files either (`Module.ios.js`, `Module.native.js`), where some Expo packages keep their native bindings: `setup`
patches it (`patches/nitro-ui-bundler@<version>.patch`) to try them first, as Metro does. The real `expo-modules-core`
is a dependency of `nitro-expo` under the alias `expo-modules-core-native`, for its native sources only.

## `setup` and `link`

- **`nitro-expo setup`** (`cli/index.ts`) configures an app once, adding only what is missing: the packages and
  aliases, `nitro-expo link && nitro-ui prepare` as `postinstall`, the `nitro-ui-cli` patch, the iOS deployment
  target, `peer = false` for Bun (so React Native is never installed as a peer) and the `nitro-expo/install`
  import. It stops if the app depends on the real `expo` or `react-native`.
- **`nitro-expo link`** (`scripts/link.ts`) finds the Expo modules among the app's dependencies, decides per
  platform from `compatibility.json` (apps can adjust with `"nitroExpo": { "include", "exclude" }`), links their
  sources and writes the manifests: SwiftPM targets on iOS, `android/generated/expo.json` on Android. It prints
  what it built and what it skipped, with the reason. A module entry in `compatibility.json` can also leave folders of
  its `ios/` sources out with `iosExclude`, each with its reason (expo-constants' legacy Objective-C service).

`compatibility.json` also generates the README table (`scripts/compat-table.ts`; CI runs it with `--check`).

## Workarounds that upstream changes would remove

| Workaround | Where | Upstream change that would remove it |
|---|---|---|
| `nitro-ui-cli` patch for iOS 16.4 | `patches/` | NitroUI: a configurable iOS platform for the app package |
| `nitro-ui-bundler` patch for platform files | `patches/` | NitroUI: resolve `.ios.js` / `.android.js` / `.native.js` files |
| `nitro-expo/install` import | `setup` | NitroUI: a hook when a JS runtime is created |
| `ReactNativeVersion.h` header | `expo/ExpoModulesJSI/shims/jsi` | Expo: detect the JSI version from JSI, not from React Native |
| `-assert-config Release` on `ExpoModulesJSI` | `Package.template.swift` | Expo: let the host supply the JS-thread check |
| Unused `TypedArray.cpp` excluded | `core-sources.json` | Expo: no duplicate symbol when linking statically |
| React Native stand-ins on Android | `shims/react` | Expo: an Android context for the v2 runtime that does not go through React Native |
| `nitro-ui.cmake` | `android/` | Expo: a v2 `CMakeLists.txt` that accepts a host-provided `jsi` |

## Known NitroUI behaviors

These come from NitroUI, not from nitro-expo, but show up when using it (found with 0.2; 0.3 still needs both
patches):

- Android Release builds with R8 crash at launch without keep rules for NitroUI itself (see
  `example/android/app/proguard-rules.pro`).
- On the first launch after installing an APK, Android sometimes recreates the Activity, which NitroUI rejects
  ("one Activity per process"); the next launch works.
- `bundleReleaseJavaScript` does not notice changes in workspace packages outside the app and can ship a stale
  bundle; touch a file of the app to force a new bundle.
