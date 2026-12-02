# Expo Modules → NitroUI compatibility layer: study and prototype

Date: 2026-12-01. Versions: NitroUI 0.2.0 (`margelo/nitro-ui@v0.2.0`, commit `8610446`), Expo SDK 58.
Conventions: **[verified]** = read in the code (file:line) or executed; **[assumed]** = inference not confirmed.
Paths: `vendor/…` for the read-only clones; `npm:<package>@<version>/…` for the npm code that was actually compiled
(installed under `example/node_modules/`).

---

## 0. Summary

- **Yes, it is feasible on iOS without touching the Expo sources, and it is verified.** `expo-haptics` (`@ExpoModule`
  macro style) and `expo-clipboard` (classic DSL, with events) run in an app created by `create-nitro-ui@0.2.0`, on
  the iOS simulator. **[verified]** The native calls are proven by LLDB breakpoints in UIKit, called from an unmodified
  `HapticsModule.swift` (§6).
- **Recommended approach: "re-host" Expo rather than reimplement it.** We recompile the published sources of
  `expo-modules-core`, `expo-modules-jsi` and the modules **as they are**, against NitroUI's Hermes. The layer only
  provides the boundary with React Native: ~25 inert declarations, 5 replacement `.mm` files and a host of about 150
  lines, which calls the **public** API `AppContext.setRuntime(_:scheduler:dispatch:)`. This API already exists for
  non-RN hosts.
- **Why it is the most maintainable.** An Expo version bump becomes a recompilation, and the compiler lists exactly
  what changed at the boundary. Going from 58.0.26 to 58.0.30 took 3 adjustments. A contributor never has to
  understand or port Expo's logic.
- **The strategic lever: Expo is already preparing runtimes that are independent of React Native.** On iOS,
  `expo-modules-jsi` depends only on `jsi.h` and receives its scheduler through a function pointer. On Android, the
  "Expo Modules v2" runtime exposes an `AttachedRuntime` "usable without React Native". The layer should follow this
  path, not work around it.
- **Android: verified for expo-haptics, same strategy.** On the emulator (API 37), unmodified `expo-haptics` runs in
  the same NitroUI app. Android's Vibrator service records the three waveforms defined in `HapticsTypes.kt`, played by
  the app, and the JS promises resolve [verified, §6.1]. The Android layer hosts the "Expo Modules v2" runtime
  published on Maven Central through its public `AttachedRuntime` API, without React Native. It is ~425 lines: Gradle,
  CMake, Kotlin host, JNI bridge and 4 Java RN stubs.
  **Limit:** on npm, `expo-clipboard` 58.0.4 still publishes its Android module with the legacy API
  (`ModuleDefinition`), which requires the legacy `expo-modules-core` runtime, tied to RN. It is therefore not covered
  on Android. Only the git tag version has moved to v2.
- **Performance, measured in Release (§10): Expo's own, with a negligible startup cost.**
  - Sync calls: identical to Expo on React Native, and **on par with Nitro** for modern modules (iOS macros 27 ns vs
    33 ns for Nitro in Swift; Android v2 43 ns vs 55 ns in Kotlin). The classic DSL is ~4× slower (121 ns), in Expo
    as here.
  - Async calls: equal to Expo/RN on both platforms. On iOS, this required a microtask-based scheduler (§10.7):
    3.0 µs instead of 6.0 µs, vs 3.2 µs under React Native. An already-settled Nitro promise costs 0.3 µs: no Expo
    async path comes close, even under React Native.
  - Startup: installing Expo costs 12 ms (iOS) and 4.5 ms (Android). The benchmark revealed, then fixed, an overhead
    of **0.9 to 2.5 s** on iOS (§10.3).
  - arm64 size: +4.6 MB on iOS, +0.7 MB compressed on Android, compared with an empty NitroUI app.
- **Blockers encountered and removed.** None is structural:
  - iOS 16.4 minimum, while NitroUI hard-codes 16.0: one-line patch;
  - a Swift 6.4.2 crash, already fixed upstream in 58.0.29;
  - an Expo Debug assertion that assumes the name of RN's JS thread: targeted workaround and draft issue.

  They are detailed in §6.4.

---

## 1. What was done, and on which versions

| Item | Version actually used | Note |
|---|---|---|
| NitroUI | 0.2.0 (`bunx create-nitro-ui@0.2.0`) | app `example/` |
| Expo, read | tag `expo@58.1.0` (`vendor/expo`, HEAD `e9871f1`) | surface analysis (§2) |
| Expo, compiled | `expo-modules-core@58.0.30`, `expo-modules-jsi@58.0.24`, `expo-modules-macros@0.29.0`, `expo-haptics@58.0.7`, `expo-clipboard@58.0.4` (npm) | **git tag ≠ npm** (88 files differ between `expo-modules-core` 58.0.26 on npm and the tag) [verified] |
| Toolchain | Xcode 27.2 (27B52), Swift 6.4.2, Bun 1.4.5, iPhone 18 Pro Max simulator iOS 27.2 | |
| Android, compiled | runtime `io.github.expo:expo-modules-v2-react:0.2.7` + compiler plugin `0.2.7-2.2.0` (Maven Central; 0.2.7 is the version pinned by `npm:expo-modules-core@58.0.30/android/build.gradle:100`, the git tag pins 0.3.1), `expo-haptics@58.0.7` | Kotlin 2.2.0, AGP 8.13.2, Gradle 8.13 (NitroUI's) |
| Android toolchain | JDK 17 (Temurin 17.0.21, already present in `~/.gradle/jdks`), NDK 29.0.14206865 (installed with `sdkmanager` during the study), SDK 36, emulator `Medium_Phone_API_37.0` (arm64) | initially, only JDK 25 and NDK 27/28 were visible |

Deliverables:

- `docs/REPORT.md` (this file);
- `docs/analysis/01-api-surface.md` (detailed matrix);
- `docs/analysis/02-android-boundary.md` (Android boundary);
- `packages/` (the layer) + `CONTRIBUTING.md` (contribution guide);
- `example/` (demo app);
- `logs/` (execution evidence: console logs, logcat, LLDB traces, Vibrator history).

---

## 2. API surface actually used (step 1)

Details with citations in `docs/analysis/01-api-surface.md`. Summary **[verified unless stated otherwise]**:

| Module | Native lines iOS / Android | iOS style | Android style | Notable points |
|---|---|---|---|---|
| haptics | 70 / 225 | macros `@JS @MainActor async` | v2 (`@JS suspend`) | `Enumerable`; no `appContext` on iOS |
| clipboard | 729 / 955 | **classic DSL** + `View` | v2 | `AsyncFunction`, `Property`, `Events`, `OnStart/StopObserving`, `Record`, `ClipboardPasteButton` view |
| store-review | 56 / 73 | macros, `@JS(.concurrent)` | classic | `SceneGeometry.foregroundScene()` (core); JS imports `expo-constants` and RN's `Linking` |
| device | 463 / 355 | classic (`Constant` ×14) | v2 | primitive types only |
| constants | 303 (277 of them ObjC) / 122 | classic + legacy ObjC | classic | `EX_REGISTER_MODULE`, `appContext.constants` |
| crypto | 689 / 593 | macros, `@SharedObject`, `@Union`, `TypedArray` | v2 + classic (AES) | exercises the most core types |
| application | 274 (163 of them ObjC) / 153 | macros + ObjC | v2 | mixed Swift/ObjC target required |
| localization | 256 / 266 | macros + `@Event` | classic | **`import React` (`RCTI18nUtil`)**; Android `I18nUtil` |
| keep-awake | 58 / 56 | macros, `appWillEnterForeground` hooks | v2 | Android: `currentActivity` (window flags) |
| battery | 142 / 306 | macros, `@Event`, `@Record` | v2 | Android: RN `LifecycleEventListener` |
| sharing | 521 / 676 | classic, `.runOnQueue(.main)` | v2 | `utilities.currentViewController()`, `config.cacheDirectory`, FS permissions; Android: `ReactActivity` |
| notifications | 2,337 / 7,446 | classic ×10 modules | classic ×14 | permissions, legacy registry, `ExpoAppDelegateSubscriber`, Firebase; iOS `RCTSharedApplication` |

Key findings:

1. **Two styles coexist on iOS.** The first, macros, generates `_decorateModule(object:in:)` and binds each member
   directly in JSI through `ExpoModulesJSI`, without `ModuleDefinition`
   (`vendor/expo-modules-macros/apple/Tests/ExpoModulesMacrosTests/ExpoModuleMacroTests.swift:676-760`). The second is
   the classic DSL. **The whitelist needs both** [verified]. A reimplementation (option B) would therefore have to
   cover both the DSL and the code generated by fast-moving macros (0.22 → 0.42 within SDK 58).
2. **Android has its own "v2"** (`io.github.expo.modules.v2`). Haptics, clipboard, device, crypto, application,
   keep-awake, battery and sharing have moved to it. Its runtime is an external artifact
   (`vendor/expo/packages/expo-modules-core/android/build.gradle:326-328`) [verified].
   **Correction after execution:** this finding holds for the git tag. On npm, `expo-clipboard@58.0.4` still publishes
   a legacy Android module (`npm:expo-clipboard@58.0.4/android/src/main/java/expo/modules/clipboard/ClipboardModule.kt`
   imports `expo.modules.kotlin.modules.Module` and `ModuleDefinition`), while the tag has the v2 version
   (`vendor/expo/packages/expo-clipboard/android/…/ClipboardModule.kt:8-15`). `expo-haptics@58.0.7` is indeed v2 on
   npm [verified]. Each module must therefore be judged **on its npm version**, which `link.ts` now does
   automatically.
3. **Minimal whitelist subset, on iOS** [verified for what ran, assumed for the rest]:
   - two binding paths: macros + `ExpoModulesJSI`, and classic DSL `ModuleDefinition`;
   - types: `Enumerable`, `Record`, `Either`/`@Union`, `TypedArray`, `SharedObject`;
   - events (C++ `EventEmitter` from `common/cpp`);
   - lifecycle hooks, which `AppContext` observes itself through `NotificationCenter`
     (`npm:expo-modules-core@58.0.30/ios/Core/AppContext.swift:325-327`);
   - `utilities.currentViewController()`, which walks the key window and does not depend on RN
     (`…/ios/Utilities/Utilities.swift:140`).

   **Conclusion: the useful subset amounts to almost all of Expo's non-view core**, which rules out a partial
   reimplementation.

---

## 3. Boundary with React Native (step 2)

### 3.1 iOS: Expo side (established by compiling, hence [verified])

| Layer | Actual RN dependency | Replaceable? | Handling in the layer |
|---|---|---|---|
| `expo-modules-jsi` (Swift ↔ JSI, 71 files) | **none**: `jsi.h` + `hermes.h`; the scheduler is a function pointer (`…/ExpoModulesJSI-Cxx/include/RuntimeScheduler.h:39,65`) | yes, natively | compiled as is against NitroUI's `HermesJSI` |
| ↳ JSI version detection | keyed on the **RN** version (`IRuntimeCompat.h:11-20`) | yes | `cxxreact/ReactNativeVersion.h` header declaring level 0.89 (same Hermes branch 260318099) |
| ↳ `jsi.apinotes` API notes | keyed on the `jsi` Clang module | yes | same content renamed for `HermesJSI`, passed to every Swift target that deserializes JSI SIL |
| ↳ `JavaScriptActor.checkIsolated()` | Debug assertion on the name of RN's JS thread (`JavaScriptActor.swift:55-63`) | **should be made configurable upstream** | `-assert-config Release` on this target only (Expo's Release behavior) |
| `expo-modules-core`, Swift (173 files compiled) | `internal import React` in `AppContext`, `ModuleHolder`, `CoreModule`, `ExpoRootViewController`… ~15 symbols (`RCTBridge`, `RCTHost`, `RCTTriggerReloadCommandListeners`, `RCTNormalizeInputEventName`, `RCTStatusBarAppearance`…) | yes | substitute `React` Clang module, inert implementations |
| `expo-modules-core`, ObjC/C++ (22 files compiled) | `RCTLog`, `RCTBridge`, `RCTImageLoader`; `common/cpp`: only `react::handleJSError` + the `CallInvoker`/`RuntimeExecutor` interfaces | yes | interface stubs; `handleJSError` → `console.error` |
| 5 structurally RN `.mm` files | `EXHostWrapper` (RCTHost), `ExpoFabricViewObjC`, `SwiftUIVirtualViewObjC(Dev)` (Fabric), `EXOptimizedFunctionUtils` (TurboModule) | yes, **but only because views are out of scope** | minimal reimplementations (`overlay/objc`), which explicitly reject what is not supported |
| Entry point | `AppContext(config:)`, `useModulesProvider(_:)`, `setRuntime(_:scheduler:dispatch:)`: **public API** (`AppContext.swift:175,201,458`) | — | called by the host (`packages/nitro-expo/ios/ExpoHost.swift`) |
| Build | ExpoModulesCore is a **mixed** Swift/ObjC module (CocoaPods); SwiftPM rejects mixed targets (tested) | yes | ObjC target whose `module.modulemap` declares `ExpoModulesCore` + Swift target with `-import-underlying-module` (technique tested in isolation, then in the app) |

The only **structural** item is view rendering (Fabric): it stays out of scope, as requested.

### 3.2 iOS: NitroUI side [verified]

- **Access to the `jsi::Runtime`.** A "raw" JSI method of a C++ HybridObject receives `jsi::Runtime&`
  (`registerRawHybridMethod`, `npm:nitro-core/native/cpp/include/NitroModules/HybridClass.hpp:237-247`). An
  implementation can extend the generated class by overriding `getHybridClass()`, which is virtual in the generated
  spec. The prototype uses this (`packages/nitro-expo/cpp/HybridExpoHost.cpp`).
- **Threading and scheduling.**
  - `Dispatcher::getRuntimeGlobalDispatcher(runtime)` (`npm:nitro-core/…/Dispatcher.hpp:32`).
  - Under NitroUI, `runAsync` posts to the main queue, then drains the microtasks when leaving JS
    (`vendor/nitro-ui/packages/nitro-ui-runtime/Sources/NitroUIRuntimeCxx/NitroUIDispatcher.cpp:36-52,76-88`).
  - This is exactly Expo's `ScheduleFn` contract, wired through a weak pointer: tasks are dropped after a reload.
- **JS runs on the main thread.** `NitroUIDispatcher::isOnDispatcher` → `ThreadUtils::isUIThread`
  (`NitroUIDispatcher.cpp:54-56`).
- **Registration and lifecycle.**
  - `nitroUIRegisterAppModules()` is generated by the CLI, from the modules whose `nitro.json` is `bare`
    (`npm:nitro-ui-cli@0.2.0/src/nativeModules.ts:19,79-111`).
  - The runtime has **no "runtime created" hook**: the install list is fixed in `JSRuntime.cpp:49-63`
    (`vendor/nitro-ui/packages/nitro-ui-runtime/Sources/NitroUIRuntimeCxx/JSRuntime.cpp`).
  - Hence the `nitro-expo/install` JS import at the top of the app.
  - Launch-time configuration of a third-party SDK is done in the `AppDelegate`, before `super`
    (`vendor/nitro-ui/docs/content/docs/native-modules.mdx:51`).
- **Build.**
  - The CLI copies the module's `Package.swift` as is into `.nitro/native/app-<name>/`, links each top-level folder,
    and places the framework packages (`nitro-core`, `nitro-hermes`…) as siblings
    (`npm:nitro-ui-cli@0.2.0/src/nativeModules.ts:173-201`).
  - The app package is generated with `platforms: [.iOS(.v16)]`, **hard-coded** (`npm:nitro-ui-cli@0.2.0/src/appPackage.ts:22`).
- **JS.**
  - The Rolldown bundler has no aliases (`npm:nitro-ui-bundler/src/buildOptions.ts:18-20`); Node resolution is enough
    to substitute `expo`, `expo-modules-core` and `react-native` with workspace packages.
  - `Platform` comes from `nitro-ui-core` (`npm:nitro-ui-bundler/src/inlinePlatform.ts:7-8`).

### 3.3 Android: what the prototype established [verified by compiling and running]

| Piece | What Expo expects | Handling in the layer (`packages/nitro-expo/android/`) |
|---|---|---|
| Runtime | `ReactRuntime.attach(reactContext, …)` reads RN's `javaScriptContextHolder` pointer (bytecode `io.github.expo.modules.v2.react.ReactRuntime$Companion.attach`) | public API `AttachedRuntime(runtimePointer, AsyncContext, engineName, globalName, ExpoContext)` (bytecode `io.github.expo.modules.v2.jsi.AttachedRuntime`), called by `NitroExpoHost.install`. The pointer comes from the same raw JSI method as on iOS (`cpp/HybridExpoHost.cpp`): the correction below is **verified on Android** |
| JS scheduler | `JSScheduler { isOnJSThread; post }` interface, implemented on the RN side by `ReactJSScheduler` | `NitroJSScheduler.kt`: `post` → JNI → Nitro's `Dispatcher::runAsync`, which enters the runtime and drains the microtasks (`vendor/nitro-ui/packages/nitro-ui-runtime/android/src/main/cpp/AndroidDispatcher.cpp:50-66,77-84`). This is the path that resolves the haptics promises after the hop to `Dispatchers.IO` |
| Android context / Activity | `androidContext` and `currentActivity` go through `ReactExpoContext.getReactContext()`, then `ReactApplicationContext` (bytecode `ReactContextExtensionsKt`) | 4 Java stubs (`shims/react/…/bridge/`): `ReactContext` (a `ContextWrapper`) + `ReactApplicationContext` + `LifecycleEventListener` + `ReadableType`. The Activity and its lifecycle come from a NitroUI `activityInitializer` (`nitro-ui-runtime/…/NitroActivity.kt:31`) + AndroidX `Lifecycle` |
| `react-android` | *runtime* dependency declared by the v2 runtime's POM (0.88.1) | excluded: it would bring `libreactnative.so` and a second `libjsi.so` |
| Runtime C++ | shipped as sources (`…:cpp@zip`); its `CMakeLists.txt` does `add_library(jsi ALIAS ReactAndroid::jsi)` | `nitro-ui.cmake` reuses this file (48 lines), but links the shared `jsi` from NitroUI's Hermes. It remains a separate `.so` (`libexpo-modules-v2.so`, with its own `JNI_OnLoad`) that the APK ships, with **a single** `libjsi.so` [verified, APK listing] |
| Kotlin compiler plugin | applied by the Gradle plugin `io.github.expo.modules.v2`, one artifact per Kotlin version | added directly to `kotlinCompilerPluginClasspath` as `0.2.7-2.2.0`: it exists for NitroUI's Kotlin 2.2.0 [verified, Maven Central]; incremental compilation disabled, as this plugin does |
| `expo-modules-core` files imported by the modules | `CodedException` (haptics), `ifNull` (clipboard) | 7 files compiled **unchanged**, listed with their reasons in `android/core-sources.json`; the legacy runtime is not compiled |
| Module manifests and resources | not merged by NitroUI | `variant.sources.manifests.addStaticManifestFile` (AGP) + `res.srcDirs`: haptics' `VIBRATE` permission is in the APK [verified, `aapt2 dump permissions`] |

### 3.3 bis Android (summary of `docs/analysis/02-android-boundary.md`, written before the prototype)

- **Legacy `expo-modules-core` is tightly bound to RN.**
  - 73 of 245 `.kt` files import `com.facebook.react`.
  - `AppContext` requires a non-null `ReactApplicationContext`.
  - The C++ links against `ReactAndroid::reactnative`, with Fabric forced on.

  [verified by the subagent]
- **The v2 runtime is designed to work without RN.**
  - Its C++ includes only `jsi.h`.
  - Only 5 of ~198 Kotlin classes touch `com.facebook.react`.
  - It exposes an `AttachedRuntime` and a `JSScheduler` interface.

  [verified on version 0.2.7, which is the one pinned by `expo-modules-core@58.0.30` on npm; the git tag pins
  0.3.1, not tested]
- **NitroUI Android**:
  - JS on the main Looper;
  - module Kotlin compiled into `:runtime`;
  - C++ statically linked into `libNitroUIRuntime.so`;
  - fbjni 0.7.0;
  - **module resources and manifests not merged**: haptics' `VIBRATE` permission would be lost [verified by the
    subagent].
- **Correction to the Android report.** It states that "no public hook exposes the `jsi::Runtime*`". This is
  inaccurate: the raw JSI method of a C++ HybridObject used on iOS comes from `nitro-core`, in shared C++, and also
  applies to Android [verified on both platforms].
- **Deadlock risks** when JS is on the main Looper:
  - `CoreModule.kt:122` does `runBlocking { withContext(Dispatchers.Main) }`, but only on the worklets path;
  - the v2 `DefaultJSScheduler` is unusable on the main thread;
  - a plain `Handler.post` does not drain the microtasks: it has to go through the Nitro `Dispatcher`.

---

## 4. Comparison of approaches (step 3)

| | A. Fork / patch expo-modules-core | B. Reimplement the Expo DSL on Nitro | C. Expo codegen → `.nitro.ts` + adapter | D. Manual port, module by module | **E. Re-host (recommended, prototyped)** |
|---|---|---|---|---|---|
| Principle | fork of Expo without RN | Expo's Swift/Kotlin API rewritten | `scan-exports` of the macros → Nitro spec | rewrite each module as a HybridObject | published sources compiled as is + minimal boundary |
| Initial effort (iOS) | 3 to 5 wk | 8 wk or more: the equivalent of `ExpoModulesJSI` and the API expected by macro-generated code must also be rewritten | 4 to 8 wk, and the adapter still has to provide the core types (`Enumerable`, `Record`, events…) | 1 to 5 days per module | **prototype done (this study); v1: 3 to 4 wk** |
| Maintenance per SDK | fork rebase, conflicts in `AppContext` (1,175 lines) | continuous drift: macros 0.22 → 0.42 within SDK 58, new hook points | drift of the `scan-exports` schema (versioned, which helps) + adapter | ×N modules; upstream fixes are lost | recompilation; the compiler lists the differences; **3 adjustments for 58.0.26 → 58.0.30** [verified] |
| Whitelist coverage | high | partial (every DSL feature to redo) | macros yes; classic DSL no (closures cannot be analyzed statically) | full but costly | high; views excluded |
| Threads | inherits RN's assumptions | to be designed | native Nitro (sync on UI thread) | native Nitro | Expo's, wired to the Nitro Dispatcher; 1 Debug assertion to adapt |
| Performance | = Expo | ? | better (direct Nitro binding) | better | = Expo, measured in Release (§10); sync for modern modules on par with Nitro; async on par with Expo, not Nitro |
| Ease of contribution | low (requires deep Expo knowledge) | low | medium | high per module, but multiplied by N | **high**: a contributor adds a stub or a name to a list, never Expo logic |
| Licenses | MIT, Expo notices | MIT, risk of copying | MIT | MIT | MIT: Expo/RN notices to keep (Expo code redistributed in binary form) |

**Recommendation: E.** It is the only approach whose maintenance cost grows neither with the number of modules nor
with the richness of the DSL. It goes in the direction of the architecture Expo is already building
(`expo-modules-jsi`, v2 runtime, `AppContext.setRuntime`). Option C remains a fallback for performance-critical
modules. Option D suits one or two strategic modules that one would want 100% Nitro.

---

## 5. Proposed whitelist

| Tier | iOS | Android (v1) |
|---|---|---|
| **1. Works as is with the layer** | **verified (§11)**: expo-haptics, expo-clipboard (except the `ClipboardPasteButton` view), expo-application (Swift + Objective-C), expo-device, expo-keep-awake, expo-battery, expo-crypto | **verified (§11)**: expo-haptics, expo-application; the other **v2 modules on npm** as Expo publishes them (§10.8) |
| **2. Needs a generic adapter** | expo-store-review (JS shims for `expo-constants` + `Linking`); expo-application and expo-constants (mixed Swift/ObjC targets to generate; constants needs an app manifest); expo-localization (`RCTI18nUtil` stub with RTL semantics); expo-sharing (`currentViewController` OK because of the key window [verified in the code], legacy FS permissions to check) | **modules still legacy on npm**: expo-clipboard@58.0.4 [verified], store-review, constants, localization. Two options: wait for their v2 version (already done in the repository for clipboard), or also host the legacy runtime (≈ option A on Android, not recommended); sharing (`ReactActivity`, `ActivityEventListener`) |
| **3. Out of reach (v1)** | expo-notifications: `AppDelegate` subscribers, permissions, task manager (feasible in v2 through a `NitroUIAppDelegate` → `ExpoAppDelegateSubscriberManager` bridge); **all views** | expo-notifications (Firebase, services, receivers); all views |

---

## 6. Prototype (step 4)

### 6.1 What ran, and where

| | Result | Evidence |
|---|---|---|
| iOS simulator (iPhone 18 Pro Max, iOS 27.2), Debug | **expo-haptics**: `impactAsync`, `notificationAsync`, `selectionAsync` | LLDB: `-[UIImpactFeedbackGenerator impactOccurred]` ← `HapticsModule.impactAsync(style=heavy)` at `HapticsModule.swift:20` ← `HapticsModule._decorateModule` (macro) ← `JavaScriptRuntime.createAsyncFunction` ← `JavaScriptRuntime.Scheduler.schedule`, on `com.apple.main-thread` (`logs/ios-lldb-haptics.log`) |
| same | **expo-clipboard**: `setStringAsync` → `true`, `hasStringAsync` → `true`, `getStringAsync` → the written string, 2 `onClipboardChanged` events received in JS | `logs/ios-console-clipboard.log` |
| same | `AppContext installed with modules: HapticsModule` (native log from the host) | `logs/ios-console-haptics.log` |
| Measurement | 1.1 to 1.4 ms per haptics call end to end (JS → native → promise resolved), without a debugger; `getStringAsync` 86 ms (simulator clipboard) | `logs/ios-console-haptics-timing.log` |
| Android emulator (`Medium_Phone_API_37.0`, arm64), Debug | **expo-haptics**: `impactAsync(Heavy)`, `notificationAsync(Success)`, `selectionAsync()`; promises resolved in 24.9 / 2.3 / 2.6 ms | `dumpsys vibrator_manager`: three effects played by `com.example.expocompatdemo`, `Step=60ms(amplitude=0.27)`, `40/100/40ms (0.20, 0.24)`, `50ms (0.12)`, which are exactly the values from `npm:expo-haptics@58.0.7/android/…/arguments/HapticsTypes.kt` (`HEAVY`: 60 ms / 70⁄255; `SUCCESS`: 40-100-40 ms / 50, 60; `SelectionType`: 50 ms / 30) (`logs/android-vibrator-dumpsys.log`) |
| same | `Expo Modules v2 attached to NitroUI's runtime with modules: HapticsModule` (native log from the host), including after a JS reload | `logs/android-logcat-haptics.log` |
| same | expo-clipboard: **not loaded**, because its Android module is legacy on npm (§2); the demo shows this instead of crashing | screenshot in the conversation, `example/src/ExpoDemo.tsx` |
| iOS non-regression | after making the shared C++ code cross-platform: build OK, haptics and clipboard (write, read, 2 events) replayed | local build (log not versioned) |
| Release / Static Hermes / R8 | **not tested**. The v2 runtime warns that the haptics enums do not implement `Enumerable` and that R8 could break them in Release (logcat `ExpoModulesV2`) | — |

The native sources of the modules and of `expo-modules-core` / `expo-modules-jsi` were **not modified**: they are
compiled through symbolic links to `node_modules` [verified]. Only one change touches a third-party package: the
one-line NitroUI patch (§6.4, #3).

### 6.2 Prototype architecture

```
JS  import 'nitro-expo/install' ──► new ExpoHost().install()        (raw JSI method, C++)
      │                                   │ jsi::Runtime& + Nitro Dispatcher (weak)
      │                                   ▼
      │                           nitroExpoInstall()  (Swift, @_cdecl)
      │                             AppContext(config:).useModulesProvider(generated)
      │                             .setRuntime(runtime, scheduler: handle, dispatch: dispatchToNitro)
      │                                   │  → AppContext.prepareRuntime() installs globalThis.expo
      ▼                                   ▼
import * as Haptics from 'expo-haptics'  ──►  globalThis.expo.modules.ExpoHaptics (JSI, unchanged Expo code)
  (unchanged module JS; 'expo' and 'expo-modules-core' resolved to JS shims, 'react-native' → Platform)
```

On Android, the same `install()` calls `nitroExpoInstall` in C++ (`android/src/main/cpp/ExpoHostAndroid.cpp`). That
function calls `NitroExpoHost.install(runtimePointer, schedulerHandle)` (Kotlin) over JNI, which runs
`ExpoModulesV2React.ensureLoaded()`, then `AttachedRuntime(…, AsyncContext(NitroJSScheduler(handle)), "hermes",
"expo", ReactExpoContext(stub))`, then `moduleRegistry.register(…)` for each class from `discoveredExpoModules()`
(a list expanded at compile time by Expo's Kotlin plugin). The v2 runtime sets `globalThis.expo.modules` itself.

### 6.3 Commands run (summary; the build logs, large and machine-specific, are not versioned)

```bash
bunx create-nitro-ui@0.2.0 ExpoCompatDemo                   # NitroUI app (now example/)
# package.json: workspaces ../packages/*, expo-modules-core-native@npm:expo-modules-core@58.0.30, expo-haptics@58.0.7, expo-clipboard@58.0.4
bun install                                                 # bunfig.toml: peer = false (never react-native)
bun patch nitro-ui-cli && bun patch --commit nitro-ui-cli   # iOS 16.4 for the app package
bun ../packages/nitro-expo/scripts/link.ts                  # links + generated manifests
bun run nitro-ui prepare
xcodebuild -project ios/NitroUI.xcodeproj -scheme NitroUI -configuration Debug \
  -destination 'platform=iOS Simulator,id=DB08E90D-…' -derivedDataPath .nitro/build CODE_SIGNING_ALLOWED=NO build
NITRO_DEV_SERVER_URL=http://localhost:8082 bun run start    # 8081 taken by another Metro on the machine
xcrun simctl install DB08E90D-… .nitro/build/Build/Products/Debug-iphonesimulator/NitroUI.app
xcrun simctl launch DB08E90D-… com.example.expocompatdemo -NitroUIDevServerURL http://localhost:8082
xcrun lldb --source logs/lldb-haptics.txt                       # auto-continuing breakpoints on UIKit

# Android
sdkmanager --install "ndk;29.0.14206865"                    # JAVA_HOME = Temurin 17 from ~/.gradle/jdks
bun ../packages/nitro-expo/scripts/link.ts && bun run nitro-ui prepare   # also generates android/generated/expo.json
(cd android && ./gradlew :app:assembleDebug -PnitroUIAbis=arm64-v8a)
adb -s emulator-5554 install -r android/app/build/outputs/apk/debug/app-debug.apk
adb -s emulator-5554 reverse tcp:8082 tcp:8082
adb -s emulator-5554 shell am start -n com.example.expocompatdemo/.MainActivity --es NitroUIDevServerURL http://localhost:8082
adb -s emulator-5554 shell dumpsys vibrator_manager          # system-side evidence
```

### 6.4 Obstacles encountered, in order: each one is a lesson

| # | Obstacle | Cause | Handling | Follow-up |
|---|---|---|---|---|
| 1 | Expo module = mixed Swift/ObjC | SwiftPM: "mixed language source files; feature not supported" | ObjC target (`module.modulemap` = `ExpoModulesCore`) + Swift `-import-underlying-module` | — |
| 2 | The modules' `Package.swift` changes contract in SDK 58 | npm 58.0.7: no dependencies ("injected by the plugin"); tag: `../ExpoModulesCoreHeaders` | the layer **generates** one target per module (name taken from `spm.config.json`/podspec, `ios/` sources unchanged) | never depend on these manifests |
| 3 | iOS 16.4 required | C++ "reference" types imported into Swift = 16.4 runtime; NitroUI hard-codes 16.0 (`appPackage.ts:22`) | `patches/nitro-ui-cli@0.2.0.patch` (1 line) + deployment target 16.4 | **Margelo issue** |
| 4 | `typedef redefinition … IRuntime` | `IRuntimeCompat.h` infers the JSI version from the RN version | `cxxreact/ReactNativeVersion.h` header = 0.89 | **Expo issue** (detect JSI, not RN) |
| 5 | The SwiftPM manifest cache ignores files that are read | lists read from a JSON file did not invalidate the cache | manifests **generated** from templates | — |
| 6 | The `expo-modules-macros` package changes structure (0.22 without a product, 0.29 with a product that makes host code link into the app) | — | macro targets declared by the layer (structure fixed by Expo in 0.42) | monitor |
| 7 | **Swift 6.4.2 crash** (SILGen) on `case .failure(let error as any Error)` in a `switch consume` (`AsyncFunctionDefinition.swift`) | compiler bug; fixed on the Expo side from 58.0.29 (`case .failure(let error)`) | moved to `expo-modules-core@58.0.30` | report to `swiftlang/swift` if not already done |
| 8 | Library evolution + C++ interop | without library evolution, consumers must enable C++ interop; with it, we hit crash #7 again on 58.0.26 | everything is built from source **with C++ interop** (NitroUI norm) | to revalidate without library evolution (build performance) |
| 9 | Duplicate symbols `expo::getTypedArrayKindForName` | `common/cpp/JSI/TypedArray.cpp` and `ExpoModulesJSI-Cxx/TypedArray.cpp`; two dynamic frameworks upstream, a single static binary here | the first one is not compiled (not used by the selected sources) | **Expo issue** |
| 10 | Expo files without `import Foundation` | CocoaPods generates an umbrella header that imports UIKit for each pod | `-Xfrontend -import-module UIKit` on the module targets | — |
| 11 | JS: modules that import `expo-modules-core` and `react-native` | the `expo-modules-core` JS pulls in RN | `expo-modules-core-native` (npm alias, for native) and JS shims for the `expo`, `expo-modules-core`, `react-native` names | — |
| 12 | **Debug assertion** `JavaScriptActor.checkIsolated()` | RN thread name hard-coded; NitroUI = JS on the main thread; triggered by the classic DSL path (clipboard) | `-assert-config Release` on `ExpoModulesJSI` only | **Expo issue** (host-provided predicate) |
| 13 | Port 8081 taken (Metro from another project) | — | dev server on 8082 + `-NitroUIDevServerURL` (`nitro-ui-dev/…/Launcher.swift:11`) | — |
| 14 | Android: tooling | NDK 29 missing; only JDK 25 on the `PATH` (Gradle 8.13 does not run on it) | NDK installed with `sdkmanager`; JDK 17 already provisioned by Gradle (`~/.gradle/jdks`) | document in the README |
| 15 | Android: the v2 runtime pulls in `react-android` | *runtime* dependency of the `expo-modules-v2-react:0.2.7` POM | `exclude group: 'com.facebook.react'` + 4 Java stubs for the RN types named by Expo | **Expo issue** (neutral Android context) |
| 16 | Android: its `CMakeLists.txt` assumes `ReactAndroid::jsi` | `add_library(jsi ALIAS …)` conflicts with Hermes's `jsi` target | `nitro-ui.cmake` replicates the 40 useful lines against NitroUI's `jsi` | **Expo issue** (host-provided `jsi`) |
| 17 | Android: `CodedException.kt` (`expo-modules-core`) depends on `expo.modules.core.errors.CodedException` | legacy ↔ v2 conversion in the same file | 2 core Java files added to `core-sources.json`, unchanged | — |
| 18 | Android: `expo-clipboard@58.0.4` still legacy on npm | npm release behind the repository | module skipped by `link.ts` (logged); tolerant demo | re-evaluate at each Expo patch |
| 19 | **iOS startup: +0.9 to 2.5 s** in `AppContext(config:)` | on creation, `AppContext` looks for an `ExpoModulesProvider` class (`AppContext.swift:153,765-824`); ours was named `NitroExpoModulesProvider`, so Expo scanned `Bundle.allFrameworks` | the generated provider is exposed as `@objc(ExpoModulesProvider)`: 3 ms instead of 0.9–2.5 s | found by the benchmark |
| 20 | Release: `performance` does not exist when `nitro-expo/install` runs | the global is only defined in Debug, or later | install time measured natively (Swift, Kotlin); the runner receives NitroUI's `Performance` clock | — |

None of these obstacles required modifying an Expo source or a published NitroUI source (apart from patch #3).

---

## 7. Maintainability and contribution

This is the main criterion requested. What guarantees it in approach E:

1. **No duplicated Expo logic.** The layer consists of ~1,460 hand-written lines:
   - ~300 lines of manifest templates;
   - ~230 lines of linking script;
   - ~400 lines of stubs and overlays;
   - the rest: the host and the JS shims.

   On the other side, 173 Swift files + 22 ObjC/C++ files from `expo-modules-core` and 71 files from
   `expo-modules-jsi` are compiled as is [verified].

   Android adds ~425 lines: `nitro-ui.gradle` 70, `nitro-ui.cmake` 48, Kotlin host 106, JNI bridge 74, RN stubs 90,
   `core-sources.json` 21, plus ~40 lines in `link.ts`. On the other side, Expo's v2 runtime (~11,000 lines of C++,
   ~200 Kotlin classes) is consumed as published on Maven Central [verified]. On Android, an Expo version bump
   therefore mostly comes down to following a Maven version, which `link.ts` reads from `expo-modules-core`.
2. **Every deviation is declarative and justified.** `core-sources.json` (exclusions and overlays, each with its
   reason), `umbrella.json`, `expo-modules.json` (whitelist). A typical contribution comes down to one line and a
   comment.
3. **The compiler acts as a drift detector.** At each SDK, new RN symbols or linked files show up as named errors.
   The diagnostics table in `CONTRIBUTING.md` says where to fix them.
4. **Proposed CI.** A matrix "Expo SDK (tracked patches) × NitroUI version" runs `link.ts` → `prepare` →
   `xcodebuild` → `nitro-ui-harness` tests (`bun run nitro-ui test --platform ios`, `npm:nitro-ui-cli/README.md`
   §Tests). It fails on any new unjustified exclusion. A weekly watch of Expo's `next` npm versions would give weeks
   of lead time.
5. **Shrinking the surface over time.** The draft issues (§9) aim to remove workarounds 3, 4, 9 and 12. Each one
   carries a `TODO` pointing to its issue, in line with `vendor/nitro-ui/AGENTS.md`.
6. **Governance.**
   - Publish under a neutral name (e.g. `nitro-expo`), MIT, with Expo/RN notices.
   - Offer Margelo to host or reference it: the `nitro-ui-missing-api` skill already encourages upstream patches and
     issues.
   - Keep the rule "zero changes to Expo sources" as a review invariant.

Estimated maintenance cost [assumed, extrapolated from the prototype]:

- a few hours per Expo patch;
- 1 to 3 days per major SDK on iOS;
- more on Android while the v2 runtime stays pre-1.0, since it has already broken within SDK 58
  (`NoSuchMethodError` between 0.2.5, 0.2.7 and 0.3.1, see `docs/analysis/02-android-boundary.md`).

---

## 8. v1 estimate, risks, open questions

### 8.1 v1 effort [assumed]

| Work package | Effort |
|---|---|
| iOS: hardening the prototype, publishable npm package, automatic `link` step before `nitro-ui prepare`, Release / Static Hermes build | 1.5 to 2 wk |
| iOS: generated mixed Swift/ObjC targets (constants, application) | 0.5 to 1 wk |
| JS: complete and tested shims (`EventEmitter`, `NativeModule`, `SharedObject`, `PermissionStatus`, RN-side `Linking`/`AppState`) | 1 wk |
| Android: harden the v2 host, **prototyped and verified** (clean reload with `close()` of the old runtime, `@Event` events, `SharedObject`, Release + R8, x86_64, tests per v2 module) | 1.5 to 2.5 wk |
| Android: modules still legacy on npm (clipboard, store-review, constants, localization): wait for their move to v2, or host the legacy runtime | 0 wk (waiting) to 4 wk or more (legacy runtime, not recommended) |
| CI matrix, harness tests per module, documentation | 1 to 1.5 wk |
| **Total v1 (tiers 1 and 2, iOS + Android v2 modules)** | **≈ 6 to 8 person-weeks** (instead of 8 to 11 before the Android prototype); iOS only: ≈ 4 to 5 wk |

### 8.2 Risks

- **Threads.**
  - JS on the main thread makes Expo's `@MainActor` paths safe (haptics). But any blocking sync call to the JS
    thread from another thread that would wait on the main thread would create a deadlock [assumed, not observed].
  - NitroUI's `runSync` does a `dispatch_sync` on the main queue (`NitroUIDispatcher.cpp:16-34`).
  - In Expo, `.withAsync`, `blocking` (`@Event(.blocking)`) and `JavaScriptCallback` in blocking mode need to be
    audited.
- **Weakened diagnostics.** Expo's isolation assertion is disabled in Debug (#12): it must be replaced with a
  correct predicate, or it will hide real calls made off the JS thread.
- **Toolchain.** Expo sources compiled with toolchains other than Expo's, such as the Swift compiler (#7), can expose
  bugs that Expo's prebuilt binaries avoid.
- **C++ interop everywhere.** Compiling the modules with C++ interop slightly changes Swift semantics and build time
  [assumed: nothing observed on 2 modules].
- **Size and build time.** `expo-modules-core` and `expo-modules-jsi` are compiled from source (~37 MB of Debug
  objects); Release not measured.
- **Unstable contracts.**
  - Structure of `.nitro/native` and sibling paths (`../nitro-hermes`) on the NitroUI 0.x side.
  - Structure of the `expo-modules-macros` and `ExpoModulesCoreHeaders` packages on the Expo side.
- **Android.**
  - The v2 runtime is pre-1.0. The compiler plugin is published per Kotlin version: today it is published for 2.2.0
    (NitroUI) up to 2.4.20 [verified], but a future Kotlin mismatch would block the build.
  - The prototype does not `close()` the old `AttachedRuntime` on JS reload: it leaks it, because NitroUI has
    already destroyed the Hermes it was borrowing. A "runtime destroyed" signal from NitroUI is needed (question 1).
  - The `ReactApplicationContext` stub makes Expo code believe it runs under RN. If a v2 module calls an RN member
    that is not provided, the error only shows up at runtime (`NoSuchMethodError`), not at compile time.
  - JS on the main Looper: `@JS suspend` bodies run on the UI thread until their first `withContext`.

### 8.3 Open questions for Margelo

1. An **official "runtime created" hook** (iOS and Android) to install globals before the app's JS, instead of
   `import 'nitro-expo/install'`? (`JSRuntime.cpp:49-63` fixes the list.)
2. Make the **app package platform** configurable, or derive it from the modules (`appPackage.ts:22`)?
3. Is the contract "SwiftPM wrapper in `.nitro/native/app-*` with the framework packages as siblings" stable?
   The prototype depends on it (`../../../nitro-hermes`).
4. Android:
   - official merging of the modules' `res/` and `AndroidManifest.xml` (the prototype goes through
     `addStaticManifestFile` from `nitro-ui.gradle`, which works but depends on an AGP detail);
   - a separate `.so` linked from `nitro-ui.cmake` (the prototype links `expo-modules-v2` to the module's static
     library so that it gets built and shipped): is this a supported use?
   - the lifecycle is covered by `activity.lifecycle` in the `activityInitializer` [verified]; a "runtime
     destroyed/reloaded" signal is still missing.
5. **Hermes/JSI** version policy relative to RN: does NitroUI follow RN's Hermes branch (today 260318099 ≙
   RN 0.89)? Expo's API detection depends on it.
6. Would you be open to referencing or hosting an official Expo layer, and to adding **resolution conditions** to
   the bundler (e.g. `"nitro-ui"`) to avoid squatting the `expo` / `react-native` names?

---

## 9. Drafts (nothing has been published)

**Issue `margelo/nitro-ui`: iOS platform of the generated app package**

> `nitro-ui-cli` writes `platforms: [.iOS(.v16)]` for the generated `NitroUIApp` package
> (`src/appPackage.ts:22`). A bare module that needs iOS 16.4 (Swift C++ reference types, e.g. Expo's
> `expo-modules-jsi`) can't be linked: SwiftPM reports that the product requires 16.4. Could the platform come from
> the app target's deployment target, or from the highest platform that the linked modules declare? Workaround: a
> one-line `bun patch` of `appPackage.ts`.

**Issue `margelo/nitro-ui`: hook on runtime creation**

> Third-party hosts (here: Expo's `AppContext`) need the `jsi::Runtime` and the runtime `Dispatcher` before app JS
> runs. Today the installed bindings are hard-coded in `JSRuntime.cpp:49-63`, so the app must import a side-effect
> module first. Could prepared modules register a runtime-installed callback, on iOS and Android?

**Issue `expo/expo`: `JavaScriptActor.checkIsolated()` assumes React Native's JS thread**

> `expo-modules-jsi/apple/Sources/ExpoModulesJSI/Runtime/JavaScriptActor.swift:55-63` asserts
> `Thread.current.name == "com.facebook.react.runtime.JavaScript"`. Hosts that run JS on another thread (NitroUI runs
> it on the main thread) trap in Debug on every dynamic isolation check, for example when building a classic
> `ModuleDefinition` with a view. Could the host provide the predicate through the scheduler it already passes to
> `JavaScriptRuntime(unsafePointer:scheduler:dispatch:)`?

**Issue `expo/expo`: `IRuntimeCompat.h` detects JSI through the React Native version**

> Without React Native headers, `IRuntimeCompat.h:15-20` aliases `jsi::IRuntime` to `jsi::Runtime` even when the JSI
> in use already defines `IRuntime`, which fails with `typedef redefinition`. Feature detection on JSI itself (for
> example `JSI_VERSION`) would make `expo-modules-jsi` usable with any Hermes.

**Issue `expo/expo`: duplicate symbols when linking statically**

> `expo::nameToKindMap` and `expo::getTypedArrayKindForName` are defined in both
> `expo-modules-core/common/cpp/JSI/TypedArray.cpp` and `expo-modules-jsi/.../ExpoModulesJSI-Cxx/TypedArray.cpp`. That
> is fine with two dynamic frameworks, but it is a duplicate-symbol error when both are linked statically.

**Issue `expo/expo`: Android context of the v2 runtime independent of React Native**

> In `expo-modules-v2-react`, `androidContext` and `currentActivity` are only resolved through `ReactExpoContext`
> (`ReactContextExtensions.kt`), so a host that attaches the runtime with `AttachedRuntime` (documented as usable
> without React Native) must still supply a `com.facebook.react.bridge.ReactApplicationContext`. The artifact also
> declares `react-android` as a runtime dependency. Could `ExpoContext` expose an Android context and activity
> provider of its own, with the React Native classes kept in a separate artifact?

**Issue `expo/expo`: make the `CMakeLists.txt` from the v2 C++ zip usable with a host-provided `jsi`**

> The `cpp@zip` of `expo-modules-v2-react` always runs `find_package(ReactAndroid)` and
> `add_library(jsi ALIAS ReactAndroid::jsi)`. A host that already has a `jsi` target (any Hermes build) has to copy
> the file. Guarding it with `if (NOT TARGET jsi)` would make it reusable as is.

**Issue `margelo/nitro-ui`: Android Release builds with R8 crash at launch**

> With `isMinifyEnabled = true` in the app's release build type, an app fresh from `create-nitro-ui@0.2.0` crashes at
> launch: `UnsatisfiedLinkError: No implementation found for com.facebook.jni.HybridData
> com.margelo.nitroui.runtime.JSRuntime.initHybrid()`. Keeping `com.margelo.**` and `com.facebook.jni.**` (and
> `-dontwarn kotlinx.serialization.**`, a compileOnly dependency) fixes it. Could nitro-ui-runtime ship consumer
> ProGuard rules for the classes it registers through fbjni?

**Issue `margelo/nitro`: JNI global references accumulated by Kotlin `Promise`**

> On Android, `JPromise::resolve` stores the result as a `jni::global_ref` (`native/android/src/main/cpp/core/JPromise.hpp:43,62-63`)
> that lives until the promise is destroyed. Settling many promises in a row (here 40,000 `Promise<Unit>` from
> `Promise.resolved(Unit)` / `Promise.async {}` in a benchmark loop) overflows ART's global reference table (51,200) and
> aborts the process: `JNI ERROR (app bug): global reference table overflow`, with 50,597 entries for `kotlin.Unit`.
> Could the reference be released once the result has been delivered to JS, or `Unit` be passed without one?

**Issue `margelo/nitro-ui`: the `bundleReleaseJavaScript` Gradle task ignores workspace packages outside the app**

> In an app whose `package.json` declares `workspaces` outside its directory (e.g. `../packages/*`), changing a file in
> such a package leaves `:runtime:bundleReleaseJavaScript` UP-TO-DATE, so the release APK ships stale JavaScript. The
> iOS release build picks the change up. Could the task's inputs include the resolved workspace packages?

---

## 10. Performance: Release benchmark

Question: does the layer perform like Nitro, like Expo, or worse than both?
Everything below is **[verified]** by measurement, except the explanations marked **[assumed]**.

### 10.1 Protocol

- **Three paths for the same empty native call**: a Nitro HybridObject (Swift / Kotlin); an Expo module
  (`bench/expo-bench`) loaded by the layer into NitroUI; the same Expo module in an Expo SDK 58 app on React Native
  (`bench/expo-rn-app`). On iOS, the Expo module exists in two styles: `@ExpoModule` macros (expo-haptics style) and
  classic DSL (expo-clipboard style). On Android, it uses Expo Modules v2.
- **Same Expo version everywhere**: the RN app is pinned to `expo@58.0.23`, which requires `expo-modules-core`
  58.0.30, like the layer. React Native 0.88.1 (the SDK 58 template version), with Expo's and RN's prebuilt binaries.
- **Same JS runner** (`bench/bench-harness`), in Release on both sides (Hermes bytecode). Per measurement: 1 warm-up
  round, then 7 rounds, median cost per call; 200,000 sync calls, 5,000 sequential async calls (2,000 on Android, see
  10.5). Each app is launched **5 times**; we report the median of the 5 medians and, in parentheses, the spread
  between launches.
- **Machines**: iPhone 18 Pro Max simulator (iOS 27.2) and Android API 37 emulator (arm64), on the same Apple Silicon
  machine. These are not real devices: absolute values are indicative, **the relative differences are the result**.
  Raw logs: `logs/bench-{ios,android}-*-run*.txt`; method: `bench/README.md`.

### 10.2 Cost per call

**iOS** (simulator, Release)

| Path | `noop()` sync | `add(a, b)` sync | async without thread hop | async with thread hop | First module access |
|---|---|---|---|---|---|
| Plain JS (floor), NitroUI | 17 ns | 19 ns | 0.2 µs | — | — |
| **Nitro** (Swift) | 33 ns | 40 ns | **0.27 µs** | 9.0 µs | 1.4 ms |
| **Expo macros, through the layer** | **27 ns** | **35 ns** | **3.0 µs** (6.0 before §10.7) | **3.0 µs** (6.0 before) | 48 µs |
| Expo macros, on React Native | 25 ns | 45 ns (35–48) | **3.2 µs** | **3.1 µs** | 71 µs |
| Expo classic DSL, through the layer | 124 ns | 237 ns | 15.3 µs (16.5 before) | 15.2 µs (16.4 before) | 49 µs |
| Expo classic DSL, on React Native | 132 ns | 246 ns | 15.5 µs | 15.3 µs | 58 µs |

**Android** (emulator, Release; noisier)

| Path | `noop()` sync | `add(a, b)` sync | async without thread hop | async with thread hop | First module access |
|---|---|---|---|---|---|
| Plain JS (floor), NitroUI | 18 ns | 26 ns | 0.4 µs | — | — |
| **Nitro** (Kotlin) | 55 ns | 81 ns | **1.1 µs** | 14.0 µs (8.5–35) | 107 µs |
| **Expo v2, through the layer** | **43 ns** | **63 ns** | 2.3 µs (1.9–5.2) | 9.6 µs (7.6–20) | 98 µs |
| Expo v2, on React Native | 56 ns | 65 ns | 2.6 µs (1.9–4.1) | 7.6 µs (6.7–15) | 784 µs |

"Without thread hop": promise settled on the JS thread (Nitro `Promise.resolved`, `@JS async` macro isolated to the
JS thread, `@JS suspend` without suspension on Android; the classic DSL always hops to the module's queue).
"With hop": `Promise.async`, `@JS(.concurrent)`, `withContext(Dispatchers.Default)`, `.runOnQueue(.global())`.

### 10.3 Startup

| | iOS | Android |
|---|---|---|
| Installing the Expo runtime into NitroUI (native timer, median of 5 launches) | **12.2 ms** (11.2–19.0) | **4.5 ms** (2.7–17.6) |
| Before the fix (#19, §6.4) | **913 to 2,550 ms** | — |

The benchmark found this overhead: `AppContext(config:)` looks up the modules provider by name
(`ExpoModulesProvider`), ours was not named that way, and Expo fell back to scanning all loaded frameworks. The fix is
one line (`@objc(ExpoModulesProvider)` on the generated class). Under React Native, this install cost is paid inside
RN's native startup and was not isolated.

### 10.4 Size (Release, arm64 only)

| | iOS (simulator `.app`, uncompressed) | Android (APK: uncompressed / compressed) |
|---|---|---|
| Empty NitroUI app (`create-nitro-ui@0.2.0`) | 19.4 MB | 37.8 / 29.7 MB |
| **+ nitro-expo layer** (Expo core + 3 modules + bench) | **24.0 MB (+4.6)** | **38.7 / 30.4 MB (+0.9 / +0.7)** |
| Expo SDK 58 app on React Native, empty + bench | 28.4 MB | 22.2 / 19.7 MB |

On iOS, the overhead comes from `expo-modules-core` and `expo-modules-jsi`, compiled from source. On Android, the v2
runtime is light (`libexpo-modules-v2.so`: 0.4 MB) and the added Kotlin weighs 0.4 MB of dex. These are not App Store
/ Play sizes: no thinning, and the NitroUI Android app does not enable R8, unlike the Expo template (12.5 vs 4.2 MB of
dex). The comparison with the RN app should therefore not be read as "NitroUI vs RN".

### 10.5 Takeaways

1. **The layer performs like Expo, with no overhead of its own**, on all sync calls (±10% difference, within the
   noise) and, since the §10.7 scheduler, on async on both platforms.
2. **Modern Expo modules are as fast as Nitro for sync calls.** iOS macros and Android v2 bind JSI directly: 27 ns vs
   33 ns (iOS), 43 ns vs 55 ns (Android). It is Expo's classic DSL that costs (≈ 4× slower), and that is also the case
   under React Native.
3. **Async on iOS was 2× slower than Expo on RN** (6.0 vs 3.2 µs): every task that Expo scheduled on the JS thread
   went through the iOS main queue. **Fixed** (§10.7): 3.0 µs.
4. **Nitro keeps the edge on short-circuited async**: a promise settled in advance costs 0.27 µs (iOS), while every
   Expo async call creates a task and schedules it (≥ 3 µs, even under RN). On the other hand, the first Nitro
   `new Bench()` costs 1.4 ms on iOS (JS prototype creation), vs 45 µs for an Expo module.
5. **Startup is negligible once #19 is fixed** (12 ms iOS, 4.5 ms Android).

### 10.6 Side findings made during the benchmark

- **nitro-core, Android**: Kotlin `Promise` objects hold one JNI global reference per settled promise until they are
  destroyed (`JPromise.hpp:43,62-63`). 40,000 promises in a burst overflow ART's table (51,200) and kill the process.
  Hence 2,000 async iterations on Android, for both apps. Draft issue in §9.
- **NitroUI, Android**: `bundleReleaseJavaScript` does not see changes to workspace packages outside the app and
  ships a stale bundle. Draft issue in §9.
- **React Native**: `setTimeout(0)` waits for the next frame (~16 ms); the "with hop" JS baseline was removed for this
  reason, as the comparison would have been meaningless.

### 10.7 Microtask-based iOS scheduler (prototype, measured)

**Before**: every task that Expo schedules on the JS thread (body of an `async` function isolated to the JS thread,
settling a promise) went through NitroUI's `Dispatcher::runAsync`, i.e. a `dispatch_async` on the main queue
followed by a microtask drain (`nitro-ui-runtime/Sources/NitroUIRuntimeCxx/NitroUIDispatcher.cpp:36-52`). Each call
therefore had to wait for one turn of the main thread's run loop.

**After** (`packages/nitro-expo/cpp/HybridExpoHost.cpp`, `AppleScheduler`): tasks go into a single FIFO queue.
- Scheduled **from the JS thread** (the common case): the queue is drained by a JS microtask (`jsi::Runtime::queueMicrotask`,
  `nitro-hermes/…/jsi/jsi.h:388`). NitroUI drains the microtasks at the end of the current JS entry (`leaveJS`), so
  the task runs right after the call, without a run loop turn.
- Scheduled **from another thread**: `runAsync`, as before, but with only one pending drain at a time, which runs
  everything that has accumulated.
- **Safety net**: the same `runAsync` drain covers a task scheduled on the main thread outside any JS execution, where
  nobody would drain the microtasks.

| iOS, Release, 5 launches | Before | After | Expo under React Native |
|---|---|---|---|
| Expo macros, async without hop | 6.0 µs | **3.0 µs** | 3.2 µs |
| Expo macros, async with hop | 6.0 µs | **3.0 µs** | 3.1 µs |
| Expo classic DSL, async | 16.5 µs | 15.3 µs | 15.5 µs |
| Sync calls, Nitro, plain JS | — | unchanged | — |

[verified] Logs: `logs/bench-ios-nitroui-mainqueue-run*.txt` (before) and `logs/bench-ios-nitroui-run*.txt` (after).
Haptics, clipboard (write, read) and the `onClipboardChanged` event were re-verified in Release and in Debug, where
NitroUI's assertions are active.

**Limits [assumed]**:
- Expo's tasks now run before timers and UI events that are already pending. A long chain of chained async calls runs
  in one go, without yielding to the main run loop (this is already the case for any JS promise chain).
- The priority passed by Expo (`priority` of `ScheduleFn`) is still ignored, as before.
- Nitro's "already settled promise" case (0.3 µs) remains out of reach without changing Expo: each `@JS async`
  function creates and schedules a Swift task. On Android, Expo's v2 runtime already starts the body in place
  (`Dispatchers.Unconfined`): this is the approach to suggest to Expo for iOS.

### 10.8 Formats of the whitelist modules on npm (latest SDK 58 version) [verified]

The module style determines speed (§10.2) and, on Android, support: the layer only hosts the v2 runtime.
Taken from the npm tarballs (latest `^58` version, December 2, 2026):

| Module | iOS | Android |
|---|---|---|
| expo-haptics 58.0.8 | macros | v2 |
| expo-application 58.1.2 | macros (+ Objective-C) | v2 |
| expo-crypto 58.0.9 | macros + classic DSL | v2 + legacy |
| expo-clipboard 58.0.4, expo-store-review 58.0.3, expo-device 58.0.5, expo-constants 58.0.16 (+ Objective-C), expo-localization 58.0.5, expo-keep-awake 58.0.4, expo-battery 58.0.4, expo-sharing 58.0.24 | classic DSL | legacy |
| expo-notifications 58.1.10 | classic DSL (×10) | legacy (×14) |

The Expo repository (tag `expo@58.1.0`) has already migrated several of these modules (clipboard, device, battery,
keep-awake, sharing on Android; §2): they will reach npm, probably with SDK 59 **[assumed]**. Consequence: a "new
formats only" policy would today reduce the whitelist to haptics (and to application, once the Objective-C targets are
handled). On iOS, keeping the classic DSL costs nothing to maintain (it is Expo's code) and its speed is the same as in
an Expo app.

---

## 11. Robustness (after the benchmark)

Everything below is **[verified]** on the iOS 27.2 simulator and the Android API 37 emulator, unless stated otherwise.

### 11.1 JS reload

- **iOS, bug fixed.** The host kept a global `AppContext` and answered "already installed" on reload: the new runtime
  no longer had `globalThis.expo.modules` ("`Haptic.impactAsync` is not available", reproduced). Expo already ties
  the lifetime of an `AppContext` to its runtime, through a `NativeState` set on `global.expo` that calls `destroy()`
  during runtime destruction (`expo-modules-core/ios/Core/AppContext.swift:484,686-722`). The host therefore creates
  one `AppContext` per runtime and no longer keeps any reference to it (`packages/nitro-expo/ios/ExpoHost.swift`).
  Verified: haptics, clipboard (write, read) and `onClipboardChanged` work after two reloads, without a crash; one
  `AppContext` is installed per runtime.
- **Android, leak and crash risk fixed.** kolibri frees an unreachable `AttachedRuntime` through a `Cleaner`, on its
  own thread (`io.github.expo.kolibri.NativeObject`): after a reload, it would have freed JSI values from an already
  destroyed runtime. The host now sets, like Expo on iOS, a `NativeState` on `global.__nitroExpo` whose destructor
  calls `NitroExpoHost.detach()` → `AttachedRuntime.close()` during runtime destruction
  (`android/src/main/cpp/ExpoHostAndroid.cpp`). Verified: "detached from a destroyed runtime" on every reload, and
  haptics works in the new runtime. The destructor runs on a thread other than the main thread: it attaches to the
  JVM (`jni::ThreadScope`) and uses a class resolved at install time.
- The demo has a "Reload JS runtime" button (`Application.reloadRuntime()`, the call behind the dev server's `r` key).

### 11.2 Android Release with R8

- **NitroUI 0.2.0 does not support R8**: the empty app from `create-nitro-ui` crashes at launch
  (`UnsatisfiedLinkError … JSRuntime.initHybrid`), hence `minifyEnabled` disabled in its template. Test workaround,
  on the app side: keep `com.margelo.**` and `com.facebook.jni.**`, `-dontwarn kotlinx.serialization.**`. Draft issue
  in §9.
- **With this workaround, the layer had a real bug**: `impactAsync(Heavy)` failed ("'heavy' is not a valid d"),
  because R8 stripped expo-haptics' enums. In an Expo app under React Native, the same call works (verified): Expo's
  R8 rules come from `expo-modules-core/android/proguard-rules.pro` (consumer rules), which the layer did not pick up
  since it does not compile `expo-modules-core` as a library.
- **Fixed**: `nitro-ui.gradle` passes this Expo file **unchanged**, plus `packages/nitro-expo/android/proguard-rules.pro`
  (the members our C++ calls by name, and a `-dontwarn` for the only RN class missing from the stubs). Verified: with
  R8, haptics (impact, notification) works, the "Success" vibration has the right waveform, and the layer needs no
  rules on the app side.
- The displayed module names came from the Kotlin classes (renamed by R8: "c, c"). They are now read from
  `expo.modules` (`ModulesHostObject::getPropertyNames`), so they are the JS names.
- The demo now keeps R8 enabled in Release (`example/android/app/build.gradle.kts`, with the NitroUI workaround in
  `proguard-rules.pro`). The §10 measurements were made before, without R8.
- NitroUI finding: on the first launch after `adb install`, Android sometimes recreates the Activity, which NitroUI
  rejects ("NitroUI currently supports one Activity per process"). Unrelated to the layer; the next launch works.

### 11.3 Extended whitelist

Versions taken from `bundledNativeModules.json` of `expo@58.0.23` (the official set for `expo-modules-core` 58.0.30).

| Module | iOS | Android | What the demo calls |
|---|---|---|---|
| expo-application 58.1.2 | **works** (Swift + Objective-C) | **works** (v2) | `applicationId`, version, build; iOS: `getIosApplicationReleaseTypeAsync` → 1 (`SIMULATOR`), through `EXProvisioningProfile` in Objective-C |
| expo-device 58.0.5 | **works** | skipped (legacy) | `modelName`, `osName`, `osVersion`, `getDeviceTypeAsync` |
| expo-battery 58.0.4 | **works** | skipped (legacy) | level and state (-1 and `UNKNOWN`: no battery on the simulator, Expo's behavior) |
| expo-keep-awake 58.0.4 | **works** | skipped (legacy) | `activateKeepAwakeAsync` / `deactivateKeepAwake`, `isAvailableAsync` |
| expo-crypto 58.0.9 | **works** | skipped (v2 + legacy mixed) | `digestStringAsync(SHA256)` (value checked with `shasum`), `randomUUID` |

Three mechanisms were added to get there, all declarative and derived from Expo's files:
- **Swift + Objective-C modules**: `link.ts` reads the `objc` target from the module's `spm.config.json` (the one Expo
  maintains for its prebuilds) and generates an Objective-C target under the Swift module's name, imported with
  `-import-underlying-module`, as for the core. The sources stay in `node_modules` (links).
- **Maven dependencies of the modules**: `link.ts` reads the `implementation`/`api` entries from the module's
  `android/build.gradle` (e.g. `com.android.installreferrer:installreferrer:2.2` for expo-application), and
  `nitro-ui.gradle` adds them.
- **Mixed modules on Android**: `link.ts` skips a module that mixes v2 and the legacy API, with a message.

### 11.4 Verified and left as is

- **Expo's global JS classes on Android** (`EventEmitter`, `NativeModule`, `SharedObject`): the v2 runtime only
  installs `globalThis.expo.modules` (`expo-modules-v2/jsi/JavaScriptRuntime.cpp:171-178`). No v2 module in the
  whitelist uses them at runtime (only as types, `declare class`, or in their web version). Nothing to add until a
  module needs them.

---

## 12. Packaging (installing in any NitroUI app)

Goal: a developer adds Expo modules to a NitroUI app without knowing how the layer works.

- **Packages.** `nitro-expo` (the NitroUI module, the native layer and the CLI) and three JS stand-ins,
  `@nitro-expo/expo`, `@nitro-expo/expo-modules-core` and `@nitro-expo/react-native`. The real
  `expo-modules-core` (for its native sources) is now a dependency of `nitro-expo` itself, under the alias
  `expo-modules-core-native`; apps no longer declare it.
- **`nitro-expo setup`** (`packages/nitro-expo/cli/index.ts`) configures an app once and only adds what is
  missing: `nitro-expo`, the stand-ins as npm aliases under the names `expo`, `expo-modules-core` and
  `react-native`, `nitro-expo link && nitro-ui prepare` as `postinstall`, the nitro-ui-cli patch (iOS 16.4), the
  iOS deployment target, `[install] peer = false` and the `nitro-expo/install` import. It stops if the app
  depends on the real `expo` or `react-native`.
- **`nitro-expo link`** no longer reads an allowlist: it finds the Expo modules among the app's dependencies and
  builds each one per platform according to `packages/nitro-expo/compatibility.json`, which also generates the
  README table (`scripts/compat-table.ts`, with a `--check` mode for CI). Apps can adjust with
  `"nitroExpo": { "include": [...], "exclude": [...] }`.
- **Verified end to end [verified]:** a fresh `create-nitro-ui@0.2.0` app, set up only through `setup` with
  packed tarballs (as from npm), then `bun add expo-haptics expo-device expo-application`. Release builds on both
  platforms. iOS: haptics, application and device respond. Android: haptics (vibrator history shows the Heavy
  waveform) and application respond; expo-device, unsupported on Android, fails with an explicit message.
- **Found by that test and fixed:** the tarball lookup matched `nitro-expo-expo-*.tgz` for `nitro-expo`; the
  missing-module error pointed at the removed allowlist file.
- **Before publishing:** reserve the `@nitro-expo` npm scope (available as of 2026-12-02). The repository URLs
  point to `github.com/huextrat/nitro-expo`.

---

## Appendix: repository layout

```
README.md                            project overview
CONTRIBUTING.md                      contribution guide for the layer
docs/REPORT.md                       this report
docs/analysis/01-api-surface.md      detailed matrix (citations per module)
docs/analysis/02-android-boundary.md detailed Android boundary
packages/nitro-expo/                 NitroUI host + replacement ExpoModulesCoreHeaders package
packages/expo-modules-core-shim/ packages/expo-shim/ packages/react-native-shim/   JS shims
example/                             demo app (src/ExpoDemo.tsx), NitroUI patch in patches/
bench/                               Release benchmark: runner, Expo bench module, reference Expo/RN app, scripts
logs/                                execution evidence: ios-lldb-haptics.log, ios-console-*.log,
                                     android-logcat-haptics.log, android-vibrator-dumpsys.log, bench-*-run*.txt,
                                     bench-sizes-*.txt (build logs not versioned)
vendor/                              read-only clones (expo@58.1.0, nitro-ui@v0.2.0, expo-modules-macros@v0.42.0)
```
