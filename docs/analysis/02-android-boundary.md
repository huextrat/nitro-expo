# 02 — Android boundary: Expo modules (SDK 58) ↔ NitroUI v0.2.0

> Written before the Android prototype. Corrections found while building it are in docs/REPORT.md (sections 2, 3.3 and 11).

Sources: `vendor/expo/packages/` (`expo-modules-core` 58.0.26, RN 0.89.0-rc.3) and `vendor/nitro-ui/` (v0.2.0). All `file:line` paths are relative to `vendor/` unless stated otherwise.
Additional source, **outside vendor**: the "Expo Modules v2" runtime is not vendored; I inspected it (read-only, `javap` + C++ sources shipped as a zip) from the local Gradle cache `~/.gradle/caches/modules-2/files-2.1/io.github.expo/` (marked **[cache v2 0.2.7]** below). Caution: the cached version is **0.2.7**, while `expo-modules-core` pins **0.3.1** (`expo/packages/expo-modules-core/android/build.gradle:100`). Findings taken from the cache are therefore **verified for 0.2.7, assumed for 0.3.1**.

Legend: **verified** = read in the code / bytecode at the cited location; **assumed** = inference not confirmed by a direct reading.

---

## 0. TL;DR

1. **Haptics and Clipboard are no longer `ModuleDefinition` modules on Android.** Both have migrated to "Expo Modules API 2.0" (`io.github.expo.modules.v2`: `@ExpoModule`, `@JS suspend fun`, `@Record`, `Enumerable`, `@Event`) — `expo/packages/expo-haptics/android/src/main/java/expo/modules/haptics/HapticsModule.kt:14-23`, `expo/packages/expo-clipboard/android/src/main/java/expo/modules/clipboard/ClipboardModule.kt:8-35`, changelog `expo/packages/expo-haptics/CHANGELOG.md:19` ("Migrate to the Expo Modules API 2.0") — **verified**. Question (B), "reimplement `ModuleDefinition` so that `HapticsModule.kt` compiles unchanged", therefore no longer applies to these two modules.
2. **The v2 runtime is designed to run without React Native.** Its C++ core references only `<jsi/jsi.h>` (no `facebook::react`, no `ReactCommon`) and links only `jsi` + `kolibri` (in-house JNI lib, static) + `log`; it exposes an `AttachedRuntime` "usable in an Android app without React Native" ([cache v2 0.2.7] `expo-modules-v2-react-0.2.7-cpp.zip: CMakeLists.txt:76-80`, `expo-modules-v2-react/OnLoad.cpp:27-29`, `expo-modules-v2/jsi/AttachedRuntime.h:10-17`) — **verified**. On the Kotlin side, only **5 classes** out of ~198 (package `io.github.expo.modules.v2.react`) reference `com.facebook.react` — **verified** (bytecode).
3. **NitroUI** compiles all module Kotlin into *a single* Android library (`:runtime`), links module C++ *statically* into `libNitroUIRuntime.so`, builds Hermes from source (no `libreactnative.so`), provides fbjni 0.7.0, and runs JS on the **main Looper**. No public hook exposes the `jsi::Runtime*` to a third-party module.
4. **Verdict**: the best Android path is a 4th option **(D): host the Expo Modules v2 runtime as is** inside NitroUI (via `AttachedRuntime` + a `JSScheduler` wired to the Nitro dispatcher + a facade for the 5 `react` classes). (A) is technically possible but costly and fragile; (B) only makes sense for modules still on the legacy DSL; (C) is a fallback plan. Details in §6.

---

## 1. `expo-modules-core` Android architecture

### 1.1 Minimal legacy path: `Module` + `ModuleDefinition { Name; AsyncFunction; Function }` → JS function

| # | Step | Class / file | Status |
|---|---|---|---|
| 1 | Module list generated at compile time: `ExpoModulesPackageList : ModulesProvider` (map `Class<out Module> → name`) | `expo/packages/expo-modules-autolinking/android/expo-gradle-plugin/expo-autolinking-plugin/src/main/kotlin/expo/modules/plugin/GeneratePackagesListTask.kt:58-116` | **verified** |
| 2 | Loaded by reflection `Class.forName("expo.modules.ExpoModulesPackageList")` | `expo/packages/expo-modules-core/android/src/main/java/expo/modules/kotlin/ExpoModulesHelper.kt:7-15` | **verified** |
| 3 | RN instantiates the `ReactPackage` `ModuleRegistryAdapter` → `NativeModulesProxy` (a `ReactContextBaseJavaModule`), which creates `KotlinInteropModuleRegistry` with `WeakReference<ReactApplicationContext>`; also adds `ExpoBridgeModule` | `…/expo/modules/adapters/react/ModuleRegistryAdapter.java:33,64-101`, `…/adapters/react/NativeModulesProxy.java:28,40-60` | **verified** |
| 4 | `KotlinInteropModuleRegistry` creates `AppContext(modulesProvider, legacyModuleRegistry, reactContextHolder)` | `…/kotlin/KotlinInteropModuleRegistry.kt:13-22` | **verified** |
| 5 | `AppContext.init` **requires** a non-null `ReactApplicationContext` (`requireNotNull`), subscribes to RN `LifecycleEventListener`/`ActivityEventListener`, then `registry.register(modulesProvider)` | `…/kotlin/AppContext.kt:117-143` | **verified** |
| 6 | `ModuleRegistry.register` → one `ModuleHolder` per module; `ModuleHolder.definition = module.definition()` | `…/kotlin/ModuleRegistry.kt:42-63`, `…/kotlin/ModuleHolder.kt:18-24` | **verified** |
| 7 | JSI installation: JS calls `ExpoBridgeModule.installModules()` (*blocking synchronous* RN method, `Thread.sleep` busy-wait) → `KotlinInteropModuleRegistry.installJSIInterop()` → `AppContext.installJSIInterop()` → `MainRuntime.install()` | `…/kotlin/ExpoBridgeModule.kt:19-42`, `…/KotlinInteropModuleRegistry.kt:99-101`, `…/AppContext.kt:162-165` | **verified** |
| 8 | `MainRuntime.install` reads the runtime pointer via `reactContext.javaScriptContextHolder` and `reactContext.catalystInstance.runtimeExecutor` | `…/kotlin/runtime/MainRuntime.kt:81-108` | **verified** |
| 9 | JNI `MainRuntimeInstaller.install(ptr, RuntimeExecutor)` (Kotlin) → C++: builds a `CallInvoker` (`RuntimeSchedulerCallInvoker` if `RuntimeSchedulerBinding` exists, otherwise `BridgelessJSCallInvoker(runtimeExecutor)`), creates `JSIContext` (fbjni HybridClass), installs `globalThis.expo`, the `EventEmitter`/`SharedObject`/`SharedRef`/`NativeModule` classes and `expo.modules` (`ExpoModulesHostObject`) | `…/kotlin/jni/MainRuntimeInstaller.kt:29-64`, `expo/packages/expo-modules-core/android/src/main/cpp/installers/MainRuntimeInstaller.cpp:52-84,110-201` | **verified** |
| 10 | JS access `expo.modules.X` → `ExpoModulesHostObject::get` → `JSIContext::getModule` → Kotlin `JSIContext.getJavaScriptModuleObject(name)` → `ModuleHolder.jsObject` (lazy) | `…/cpp/ExpoModulesHostObject.cpp:25,50`, `…/cpp/JSIContext.h:56`, `…/kotlin/jni/JSIContext.kt:119` , `…/kotlin/ModuleHolder.kt:38-57` | **verified** |
| 11 | `ModuleHolder.jsObject`: `JSDecoratorsBridgingObject` exports constants / functions / properties / views / classes, then `JavaScriptModuleObject(deallocator, name).decorate(...)` | `…/kotlin/ModuleHolder.kt:46-79`, `…/kotlin/jni/JavaScriptModuleObject.kt:16-33` | **verified** |
| 12 | `AsyncFunction` → `JSDecoratorsBridgingObject.registerAsyncFunction` (JNI); on call, C++ creates a `PromiseImpl(JavaCallback)` and calls back the Kotlin body, which is dispatched on a queue (§3) | `…/kotlin/functions/AsyncFunctionComponent.kt:23-78`, `…/kotlin/jni/decorators/JSDecoratorsBridgingObject.kt:42-51` | **verified** |
| 13 | `promise.resolve(v)` → `JavaCallback.invoke` → C++ `jsInvoker->invokeAsync(...)` (back on the JS thread) | `…/kotlin/jni/PromiseImpl.kt:19-21`, `…/cpp/JavaCallback.cpp:76-82` | **verified** |
| 14 | Release of C++ objects held by Kotlin: `JNIDeallocator` (registry of `Destructible`, `deallocate()` when the runtime is destroyed) | `…/kotlin/jni/JNIDeallocator.kt:14,45,53`, `…/kotlin/runtime/MainRuntime.kt:70,110-118` | **verified** |

Key point: **nothing in steps 1→14 is reachable without a `ReactApplicationContext`** (step 5) or without the RN `javaScriptContextHolder` pointer + `RuntimeExecutor` (step 8) — **verified**.

### 1.2 `expo-modules-core` C++: what gets linked

- `EXPO_COMMON` links `ReactAndroid::jsi`, `fbjni::fbjni`, **`ReactAndroid::reactnative`** (`libreactnative.so`) — `expo/packages/expo-modules-core/android/cmake/common.cmake:22-28` — **verified**. `find_package(ReactAndroid REQUIRED CONFIG)` and `find_package(fbjni REQUIRED CONFIG)` — `…/android/cmake/variables.cmake:17-18` — **verified**.
- Forced definitions `-DIS_NEW_ARCHITECTURE_ENABLED=1 -DRN_FABRIC_ENABLED=1 -DRN_SERIALIZABLE_STATE=1` — `…/cmake/common.cmake:15-17` — **verified** (so the Fabric code is always compiled).
- The PCH includes `react/jni/ReadableNativeArray.h`, `ReadableNativeMap.h`, `WritableNativeArray.h`, `WritableNativeMap.h` — `…/src/main/cpp/ExpoHeader.pch:17-20` — **verified**.
- *Compiled* RN symbols (not just headers) in use: `react::LongLivedObjectCollection` (`…/cpp/ExpoModulesHostObject.cpp:7,21`, `JavaCallback.h:14`, `MethodMetadata.cpp:12`), `react::RuntimeSchedulerBinding` / `RuntimeSchedulerCallInvoker` (`…/cpp/installers/MainRuntimeInstaller.cpp:11-12,64-66`), `react::JRuntimeExecutor` / `CallInvokerHolder` (`…/cpp/installers/MainRuntimeInstaller.h:5-11`), `cxxreact/ErrorUtils.h` (`expo/packages/expo-modules-core/common/cpp/EventEmitter.cpp:5`), Fabric (`react/renderer/...` in `common/cpp/fabric/*`, `cpp/fabric/*`) — **verified**.
- `CallInvoker` is the way back to the JS thread: `JSIContext` receives a `std::shared_ptr<react::CallInvoker>` (`…/cpp/JSIContext.h:15,40-44`), used by `JavaCallback` (`JavaCallback.cpp:82,274`) and `scheduleOnJSThread` (`JSIContext.cpp:157`) — **verified**.
- `JNI_OnLoad` registers ~17 fbjni classes (`…/cpp/JNIInjector.cpp:29-57`) — **verified**.
- Gradle excludes `libreactnative.so`, `libjsi.so`, `libfbjni.so`… from packaging because the RN app provides them (`expo/packages/expo-modules-core/android/build.gradle:222-264`) — **verified**.
- Gradle dependencies: `implementation 'com.facebook.react:react-android'` (l.316), `compileOnly 'com.facebook.fbjni:fbjni:0.5.1'` (l.318), `kolibri-android` (l.326), `api expo-modules-v2-react:0.3.1` + C++ zip (l.327-328) — **verified**.

### 1.3 Where `com.facebook.react` is used (Kotlin) + count

Count (re-verified, `grep`):

| Scope | total `.kt` | `.kt` with `^import com.facebook.react` | `.kt` mentioning `com.facebook.react` (incl. FQN) |
|---|---|---|---|
| `src/main` + `src/compose` (shipped code) | **245** | **73** | **78** |
| of which `src/main` only | 236 | 70 | 75 |
| full tree (with tests) | 326 | 91 | — |
| `.java` `src/main` | 51 | 13 | — |

→ The old figure "72/245" must be corrected to **73/245** (78 when counting fully qualified references, e.g. `KPromiseWrapper.kt`, `PromiseImpl.kt`, `ExpectedType.kt`, `ShadowNodeProxy.kt`, `EdgeToEdgePackage.kt`) — **verified**.

Most imported RN types (shipped code): `bridge.Dynamic` ×30, `ReadableArray` ×17, `ReadableMap` ×16, `ReactApplicationContext` ×13, `ReadableType` ×8, `ReactContext` ×8, `WritableMap` ×6, `turbomodule.core.CallInvokerHolderImpl` ×4, `uimanager.*` (ViewManager, ThemedReactContext, StateWrapper…) — **verified**. The type converters are typed with RN types: 23/42 files in `kotlin/types/` import RN (e.g. `types/AnyType.kt:3` `Dynamic`) — **verified**.

Requested structural usages:
- `ReactApplicationContext`: `AppContext.kt:10,50,118`, `runtime/MainRuntime.kt:25,32`, `runtime/Runtime.kt:13`, `KotlinInteropModuleRegistry.kt:16`, `v2/AppExpoContext.kt:12` — **verified**.
- `CallInvokerHolderImpl` / `RuntimeExecutor`: `kotlin/jni/MainRuntimeInstaller.kt:3-5,17-64` — **verified**.
- `ReactContext.currentActivity`: `AppContext.kt:381-392` (fallback after the legacy `ActivityProvider`) — **verified**.
- Lifecycle: `addLifecycleEventListener` / `addActivityEventListener` (`AppContext.kt:123-124`), `ReactLifecycleDelegate`; `onHostResume` requires `AppCompatActivity` (`AppContext.kt:310-312`) — **verified**.
- Events: `KModuleEventEmitterWrapper` emits via JSI (`JNIUtils.emitEvent`) but keeps an `RCTDeviceEventEmitter` / `UIManagerHelper` path (`kotlin/events/KModuleEventEmitterWrapper.kt:5-9,51,76-79`) — **verified**.
- Networking: RN `OkHttpClientProvider` (`AppContext.kt:11,248-252`) — **verified**.

### 1.4 Expo Modules v2 (new in SDK 58) — Android architecture

- Enabled by `expoModule { v2 true }` (`expo/packages/expo-haptics/android/build.gradle:9-11`, `expo-clipboard/android/build.gradle:9-11`) → the Expo Gradle plugin applies `io.github.expo.modules.v2` (`expo/packages/expo-modules-core/expo-module-gradle-plugin/src/main/kotlin/expo/modules/plugin/ProjectConfiguration.kt:43-44`, `…/ExpoModulesGradlePlugin.kt:32-33`) — **verified**.
- This plugin adds a **Kotlin compiler plugin** `io.github.expo:expo-modules-v2-compiler-plugin:<v2>-<kotlinVersion>` (cached artifact: `0.2.7-2.4.20`), which generates `define$ExpoModulesV2(ModuleBuilder)` and expands `discoveredExpoModules()` — [cache v2 0.2.7] `expo-modules-v2-gradle-plugin-0.2.7.jar: io/github/expo/modules/v2/gradle/BuildConfig` (`KOTLIN_PLUGIN_NAME`, uses `getKotlinPluginVersion`); error message of `ModuleDiscoveryKt.discoveredExpoModules` — **verified**.
- Discovery: `ExpoModulesV2ModuleList.getModules() = discoveredExpoModules()` (`expo/packages/expo/android/src/main/java/expo/modules/ExpoModulesV2ModuleList.kt:13-15`); loaded by reflection by `ExpoModulesV2Host` (`expo/packages/expo-modules-core/android/src/main/java/expo/modules/v2/ExpoModulesV2Host.kt:71-97`) — **verified**. Documented alternative: "register the modules by hand with `ModuleRegistry.register()`" ([cache v2 0.2.7] `ModuleDiscoveryKt`) — **verified**.
- RN installation: `ExpoModulesV2Host.install` → `ExpoModulesV2React.ensureLoaded()` (loads `libexpo-modules-v2.so` via kolibri) → `ReactRuntime.attach(reactContext, context = AppExpoContext(...))` → `moduleRegistry.register(module)` (`…/v2/ExpoModulesV2Host.kt:14-49`), called from `AppContext.installJSIInterop` (`AppContext.kt:162-165`) — **verified**.
- `ReactRuntime.attach` = `ReactJSScheduler(reactContext)` + `AsyncContext(scheduler)` + `nativeCreate(javaScriptContextHolder.get(), …)` ([cache v2 0.2.7] bytecode `ReactRuntime$Companion.attach`) — **verified**. `ReactJSScheduler.post` = `reactContext.runOnJSQueueThread(job then drainMicrotasks)`; `isOnJSThread` = `isOnJSQueueThread()` — **verified** (bytecode).
- v2 classes referencing RN: `react/ReactContextExtensionsKt`, `react/ReactExpoContext`, `react/ReactJSScheduler`, `react/ReactRuntime`, `react/ReactRuntime$Companion` — and **no other** out of 198 `.class` files — **verified** (binary grep). The C++ (~11,000 lines) contains no occurrence of `facebook::react`/`ReactCommon`/`<react/`; it includes `<jsi/jsi.h>` (37 times) — **verified**.
- The C++ is shipped **as source** (`expoModulesV2Cpp(...:cpp@zip)`) and compiled in the app build (`expo/packages/expo-modules-core/android/cmake/modulesV2.cmake:1`); the zip's `CMakeLists.txt` calls `find_package(ReactAndroid)` only for `add_library(jsi ALIAS ReactAndroid::jsi)` ([cache v2 0.2.7] `CMakeLists.txt:27-28`) — **verified**. kolibri is a prefab **static archive** (`libkolibri.a`, `"static": true`), without fbjni — **verified**.
- In standalone mode (no pre-existing `globalThis.expo`), v2 creates `globalThis.expo = { modules: <HostObject> }` and `globalThis.ExpoModulesCore` ([cache v2 0.2.7] `expo-modules-v2/jsi/JavaScriptRuntime.cpp:140-193`) — **verified**. It **does not install** the `expo.EventEmitter`, `SharedObject`, `NativeModule` classes that the legacy path sets up (`MainRuntimeInstaller.cpp:177-180`) — **assumed** (not found in the zip; JS-side impact to be handled by the JS analysis).

---

## 2. Structural vs replaceable

### 2.1 Legacy (`expo-modules-core`)

| Piece | Replaceable? | Justification |
|---|---|---|
| Obtaining a `jsi::Runtime*` | **Replaceable** | A plain `jlong` passed to `MainRuntimeInstaller.install` (`MainRuntimeInstaller.cpp:59`) — **verified** |
| `CallInvoker` / scheduler | **Replaceable** | `react::CallInvoker` is an almost header-only interface (`invokeAsync`); the installer already has a `BridgelessJSCallInvoker(RuntimeExecutor)` path (`MainRuntimeInstaller.cpp:67-69`) — **verified**; can be reimplemented on top of a Nitro `Dispatcher` — **assumed** |
| Activity / Context provider | **Replaceable** | `CurrentActivityProvider` + legacy `ActivityProvider` (`AppContext.kt:381-392`) — **verified** |
| Lifecycle events | **Replaceable** | `ReactLifecycleDelegate` relays to `onHostResume/Pause/Destroy/onActivityResult/onNewIntent` (`AppContext.kt:306-369`) — **verified** |
| `ReactApplicationContext` stored in `AppContext`/`Runtime` | **Structural** | Type of the public constructors (`AppContext.kt:47-51`, `Runtime.kt:13`) and `requireNotNull` (`AppContext.kt:118`) — **verified** |
| `Dynamic`/`ReadableMap` converters | **Structural** | 23/42 files in `types/` — **verified** |
| `LongLivedObjectCollection`, `RuntimeSchedulerBinding`, `ReadableNativeMap` (C++) | **Structural** (compiled code from `libreactnative.so`) | §1.2 — **verified** |
| Fabric / view managers | **Structural** (out of the non-view scope, but compiled regardless because `RN_FABRIC_ENABLED=1`) | `common.cmake:16`, `main.cmake:1-18` — **verified** |
| Installation via `ExpoBridgeModule`/`NativeModulesProxy` (RN NativeModule) | **Structural** for the trigger; can be bypassed by calling `installJSIInterop` yourself — **assumed** |

### 2.2 v2

| Piece | Replaceable? | Justification |
|---|---|---|
| Runtime | **Designed for it** | public `AttachedRuntime(runtimePointer, AsyncContext, engineName, globalName, ExpoContext)` ([cache v2 0.2.7] `javap io.github.expo.modules.v2.jsi.AttachedRuntime`) — **verified** |
| Scheduler | **Designed for it** | interface `JSScheduler { isOnJSThread; post; postOrExecuteIfOnJsThread; drainPending; awaitJob; close }`; public `AsyncContext(JSScheduler)` — **verified** |
| Context | **Designed for it** | `open class ExpoContext` (not final); `ReactExpoContext` is just a subclass — **verified** |
| `androidContext` / `currentActivity` / `reactContext(OrNull)` extensions | **Coupled to RN** | implemented via `instanceof ReactExpoContext` then `ReactApplicationContext.getCurrentActivity()` ([cache v2 0.2.7] bytecode `ReactContextExtensionsKt`) — **verified**. This is the **only** blocker for Haptics |
| `ClipboardEventEmitter` (the module's own code) | **Coupled to RN** | `ReactContext.addLifecycleEventListener` (`expo/packages/expo-clipboard/android/src/main/java/expo/modules/clipboard/ClipboardEventEmitter.kt:7-8,30,37`) — **verified** |
| `CodedException` | **Coupled to expo-modules-core** | `expo.modules.kotlin.exception.CodedException : io.github.expo.modules.v2.JavaScriptThrowable`, but the file imports RN `ReadableType` (`…/kotlin/exception/CodedException.kt:3,27,240,288`) — **verified** |

---

## 3. `AsyncFunction` dispatch and JS = main Looper

### 3.1 Legacy
- `AsyncFunction` (non-suspend body): `Queues.DEFAULT` → `appContext.modulesQueue.launch`; `Queues.MAIN` → `mainQueue.launch`; `CustomQueue` → `queue.scope.launch` (`…/kotlin/functions/AsyncFunctionComponent.kt:59-78`) — **verified**.
- `Coroutine` (suspend): same scope choice (`…/functions/SuspendFunctionComponent.kt:36-42`) — **verified**.
- `modulesQueue` = a **dedicated `HandlerThread`** `expo.modules.AsyncFunctionQueue` (serialized), `mainQueue` = `Dispatchers.Main`, `backgroundCoroutineScope` = `Dispatchers.IO` (`AppContext.kt:75-102`) — **verified**.
- Return: `PromiseImpl.resolve` → `JavaCallback` → `CallInvoker::invokeAsync` (`JavaCallback.cpp:76-82`) — **verified**. `Function` (sync) runs directly on the calling JS thread — **assumed** (not re-read in detail).

### 3.2 v2
- `@JS suspend fun`: `PromiseHandle.launch` launches in `AsyncContext.exportScope` = `SupervisorJob + CoroutineName("expo-modules-v2") + Dispatchers.Unconfined` → the body starts **inline on the calling JS thread** until the first suspension; inline settlement if there is no suspension (`inlineWindow`), otherwise `postSettle`/`resolveOnJSThread` → `JSScheduler.post` ([cache v2 0.2.7] bytecode `AsyncContext.<init>`, `PromiseHandle.launch`) — **verified** (fine-grained settlement mechanics: **assumed**).
- Haptics/Clipboard switch to `Dispatchers.IO` / `Dispatchers.Main` themselves via `withContext` (`HapticsModule.kt:42,48`, `ClipboardModule.kt:38,48,62,73,96,111`) — **verified**.

### 3.3 JS on the main Looper (NitroUI): risks

NitroUI: "A Hermes runtime confined to Android's main Looper" + `checkMainThread()` (`nitro-ui/packages/nitro-ui-runtime/android/src/main/java/com/margelo/nitroui/runtime/JSRuntime.kt:13,52-56`); the dispatcher treats the creation thread (main) as the JS thread (`…/android/src/main/cpp/AndroidDispatcher.cpp:11-24`) — **verified**.

| Case | Risk | Status |
|---|---|---|
| Legacy `Queues.MAIN` (`mainQueue.launch`) | No blocking: a plain post on the main Looper; scheduling delayed by one loop iteration | **assumed** (code reading, no execution) |
| Legacy `CoreModule`: `runBlocking { withContext(Dispatchers.Main) { … } }` called from the JS thread | **Certain deadlock** if JS = main (main is blocked by `runBlocking`, non-immediate `Dispatchers.Main` re-posts onto that same main). Worklets path only | `…/kotlin/defaultmodules/CoreModule.kt:122-126` **verified**; deadlock **assumed** (kotlinx semantics) |
| Legacy `MainJSHeapAccessExecutor.runOnQueueSync` from a background thread while main waits on that thread | Classic deadlock (circular wait) | `…/kotlin/jni/JSHeapAccessExecutor.kt:26-33,68-97` **verified**; scenario **assumed** |
| Legacy `AppContextActivityResultRegistry.reregister` (`CountDownLatch` on a main post from IO) | OK as long as main does not wait on IO | `…/kotlin/activityresult/AppContextActivityResultRegistry.kt:258-273` **verified** |
| Nitro `AndroidDispatcher::runSync` from a non-main thread | Blocks the calling thread until it runs on main; deadlock if main waits on that thread | `AndroidDispatcher.cpp:35-48` **verified** |
| v2 `DefaultJSScheduler` (semaphore, `awaitJob`, `runEventLoop`) | **Do not use it** on main: designed for a blocking event loop (desktop); a "post on main" scheduler is needed | [cache v2 0.2.7] `javap DefaultJSScheduler`, `JavaScriptRuntime.runEventLoop` **verified**; usage **assumed** |
| Microtasks: a raw `Handler(mainLooper)` post that runs JS outside `withJSEntry` | JS promises not drained / JS run while the host is "inactive" (`_active=false`, tasks normally put in `_pending`) | `AndroidDispatcher.cpp:50-66,77-84,94-105` **verified** → the `JSScheduler` must go through the Nitro `Dispatcher` (or call `drainMicrotasks`) — **assumed** |
| Sync functions / inline bodies (Unconfined) | All I/O before the first suspension runs **on the UI thread** → jank, no deadlock | **assumed** |

---

## 4. NitroUI Android

### 4.1 Compiling module Kotlin
- A single Android lib `:runtime` (`com.android.library` + plugin `com.margelo.nitroui`) — `nitro-ui/packages/nitro-ui-runtime/android/build.gradle.kts:3-7`; the app project only includes `:app` and `:runtime` — `nitro-ui/packages/nitro-ui-cli/android/project/settings.gradle.kts:21-24` — **verified**.
- For each discovered module, adds `android/src/main/java` **and** `nitrogen/generated/android/kotlin` to the `java.srcDirs` of `:runtime` — `build.gradle.kts:115-120` — **verified**. Only **Java/Kotlin sources** are added: **neither `res/` nor `AndroidManifest.xml`** of the modules are merged — **verified** (no other `sourceSets` entry). Consequence: Haptics' `VIBRATE` permission (`expo/packages/expo-haptics/android/src/main/AndroidManifest.xml:2`) and Clipboard's `FileProvider` + `res/xml/clipboard_provider_paths.xml` (`expo/packages/expo-clipboard/android/src/main/AndroidManifest.xml:3-11`) would be lost — **verified** (merge) / runtime impact **assumed**.
- Then applies the module's `android/nitro-ui.gradle` (takes precedence), otherwise its `android/build.gradle`, as a *script plugin* on `:runtime` — `build.gradle.kts:124-128` — **verified**. An Expo module's `build.gradle` (`plugins { id 'com.android.library'; id 'expo-module-gradle-plugin' }`) cannot be applied this way — **assumed** (`plugins {}` block not allowed in an applied script).
- Discovery: only dependencies with a `nitro.json` `environment: "bare"` with `android.cxxLibName` — `nitro-ui/packages/nitro-ui-cli/src/nativeModules.ts:19-24,58-60,92-95` — and with a `nitrogen/generated/android/<cxxLibName>+autolinking.cmake` — `…/src/prepareAndroid.ts:37-42` — **verified**. A raw Expo package is **never** discovered; a Nitro "compat" package that injects it is required.
- `NitroActivityInitializer`s declared via `package.json` `nitroUI.android.activityInitializer` → generated list `NitroUIActivityInitializers.kt` — `prepareAndroid.ts:10-14,46-63`; example `nitro-ui/packages/nitro-mmkv/package.json` (`"activityInitializer": "com.margelo.nitro.storage.StorageModule"`) and `…/nitro-mmkv/android/src/main/java/com/margelo/nitro/storage/StorageModule.kt:8-20` — **verified**.
- Toolchain versions: Kotlin **2.2.0**, AGP **8.13.2**, Gradle **8.13** (`nitro-ui/packages/nitro-ui-cli/android/project/build.gradle.kts:1-5`, `…/gradle/wrapper/gradle-wrapper.properties`), `minSdk 26`, `compileSdk 36`, NDK 29 (`nitro-ui-runtime/android/build.gradle.kts:54-57`) — **verified**. Expo SDK 58: AGP 9.2.1 (`expo-modules-core/expo-module-gradle-plugin/build.gradle.kts:32`) and v2 compiler plugin published per Kotlin version (`-2.4.20` in the cache) — **verified**; existence of an `expo-modules-v2-compiler-plugin:0.3.1-2.2.0` — **assumed / to be checked** (otherwise NitroUI must be upgraded to Kotlin 2.4.x).
- Repositories: `google()` + `mavenCentral()` with `FAIL_ON_PROJECT_REPOS` (`…/android/project/settings.gradle.kts:11-14`) — **verified**; the `io.github.expo:*` artifacts are on Maven Central — **assumed** (present in the Gradle cache under this group).

### 4.2 Module CMake
- For each module: `add_library(<cxxLibName> STATIC)`, inclusion of `…+autolinking.cmake`, glob of `cpp/*.cpp` and `android/src/main/cpp/*.cpp`, `include(android/nitro-ui.cmake OPTIONAL)`, then `target_link_libraries(NitroUIRuntime PRIVATE <lib>)` — `nitro-ui/packages/nitro-ui-cli/src/prepareAndroid.ts:101-118` — **verified**. So **all module C++ ends up statically in `libNitroUIRuntime.so`** (`nitro-ui-runtime/android/CMakeLists.txt:85-93,113-115`) — **verified**.
- Registration: the generated `NitroUIAppOnLoad.cpp` calls `margelo::nitro::<ns>::registerAllNatives()` from the single `JNI_OnLoad` (`prepareAndroid.ts:125-134`, `nitro-ui-runtime/android/src/main/cpp/OnLoad.cpp:15-30`) — **verified**. On the nitrogen side: `HybridClassRegistry::registerHybridClass("storage.MMKV", …)` (`nitro-ui/packages/nitro-mmkv/nitrogen/generated/android/NitroStorageOnLoad.cpp`) — **verified**.
- Example `nitro-ui.cmake`: `find_package(mmkv)` + `target_link_libraries(NitroStorage mmkv::mmkv)` (`nitro-ui/packages/nitro-mmkv/android/nitro-ui.cmake:1-4`); Gradle deps via `android/build.gradle` (`…/nitro-mmkv/android/build.gradle:1-3`) — **verified**.
- Consequence for v2: its `OnLoad.cpp` defines its own `JNI_OnLoad` ([cache v2 0.2.7] `expo-modules-v2-react/OnLoad.cpp:19`) → it **cannot** be linked statically into `libNitroUIRuntime.so` (duplicate symbol); it must stay a separate `.so`, `libexpo-modules-v2.so` (name loaded by `ExpoModulesV2.load` → `Kolibri.load("expo-modules-v2")`) — **verified** (bytecode) / feasibility of adding a SHARED target via `nitro-ui.cmake` — **assumed**.

### 4.3 Access to `jsi::Runtime` / Hermes
- `AndroidRuntime` creates `facebook::hermes::makeHermesRuntime(config)` and an `AndroidDispatcher`, installs Nitro (`install(*_runtime, _dispatcher)`), the layout bindings and WebSocket — a **fixed** list in the constructor (`nitro-ui/packages/nitro-ui-runtime/android/src/main/cpp/AndroidRuntime.cpp:14-38`) — **verified**. The runtime is a private member (`AndroidRuntime.hpp:20-21`); `JSRuntime.kt` only exposes `evaluateFile`, `setActive`, `handleMemoryPressure`, `close` (`JSRuntime.kt:26-50`) — **verified**.
- ⇒ **No public extension point** for a third-party module to get `jsi::Runtime*` or install a global when the runtime is created — **verified** (reading the NitroUI runtime). Possible approaches: (i) a C++ Nitro HybridObject with a method that receives the current runtime through the nitro-core API, (ii) a NitroUI PR adding a "runtime installer" hook similar to `activityInitializer` — **assumed** (`nitro-core` sources missing from the vendor tree: `nitro-ui/packages/nitro-core/Package.swift:5` "`native` is prepared from the pinned nitro-core npm dependency", version `1.0.0-alpha.nightly.137.gd4793c40b8b8` in the `nitro-ui/package.json` catalog).

### 4.4 Activity, Context, lifecycle
- `NitroActivity : AppCompatActivity`; calls each `NitroActivityInitializer.onCreate(this)` on the main thread before JS starts (`nitro-ui/packages/nitro-ui-runtime/android/src/main/java/com/margelo/nitroui/runtime/NitroActivity.kt:18,25-31`, `NitroActivityInitializer.kt:3-6`) — **verified**. AppCompat satisfies the legacy `check(activity is AppCompatActivity)` (`AppContext.kt:310-312`) — **verified**.
- The runtime survives Activity recreation (`NitroSession : ViewModel`, `NitroSession.kt:7-19`); `setActive(false)` on `onDestroy`/reload (`NitroActivity.kt:80,90-94`) — **verified**.
- Current Activity: `AndroidHost.activity` (`FragmentActivity`), `AndroidHost.context`, interface `ActivityAttachment { onActivityAttached; onActivityDetached }` (`nitro-ui/packages/nitro-ui-renderer/android/src/main/java/com/margelo/nitro/renderer/AndroidHost.kt:9-21,29-31,42-46`) — **verified**.
- No NitroUI "host resume/pause" bus: you have to rely on `activity.lifecycle` (AndroidX) from the initializer — **assumed** (sufficient for `ON_RESUME/ON_PAUSE/ON_DESTROY`, `addOnNewIntentListener`, `ActivityResultRegistry`).

### 4.5 fbjni, `libreactnative.so`
- **fbjni present**: `implementation("com.facebook.fbjni:fbjni:0.7.0")` (`nitro-ui-runtime/android/build.gradle.kts:140`), `find_package(fbjni REQUIRED CONFIG)` (`CMakeLists.txt:7`), `NitroModules` links `jsi fbjni::fbjni android log` (`CMakeLists.txt:47`) — **verified**. (Legacy Expo compiles against fbjni 0.5.1 `compileOnly` — minor version gap, compatibility **assumed**.)
- **`libreactnative.so` absent**: no occurrence of `reactnative`, `react-android`, `ReactAndroid` or `com.facebook.react` in `nitro-ui/packages` and `nitro-ui/apps` (`.kts/.gradle/.cmake/.txt/.kt/.cpp/.hpp`) — **verified** (empty grep).

### 4.6 Hermes / JSI
- Hermes built **from source** (`add_subdirectory("${NITRO_HERMES}/hermes" …)`, `HERMES_BUILD_SHARED_JSI ON`, Intl ON, JIT off) — `nitro-ui-runtime/android/CMakeLists.txt:9-29` — **verified**. Submodule `facebook/hermes` @ **`26fbb82fad39d9d06901adb1d6d630dacc84c877`** (`git ls-tree`, `.gitmodules`), `HERMES_RELEASE_VERSION "260318099.0.0"` (`nitro-ui/packages/nitro-hermes/Package.swift:15,40`) — **verified**. The submodule is not checked out in the vendor tree (empty folder) — **verified**.
- Expo SDK 58: RN **0.89.0-rc.3** (`expo/packages/expo/bundledNativeModules.json:104`), `hermes-compiler@260318099.0.8` (`expo/pnpm-lock.yaml:12653`) — **verified**. Same Hermes release branch (260318099) as NitroUI → JSI very likely identical — **assumed** (headers not compared, submodule missing).
- The v2 runtime only needs `jsi.h` and is **compiled from source** in the app → it compiles against NitroUI's JSI; the only requirement: share **the same** `jsi` implementation (ideally the shared `libjsi.so` that `HERMES_BUILD_SHARED_JSI` is supposed to produce) to avoid two copies of `jsi.cpp`/RTTI across `.so` files — **assumed**.
- Legacy: additionally requires compiled `ReactCommon` (CallInvoker, LongLivedObject, RuntimeScheduler) and `react/jni` — incompatible without stubs (§1.2) — **verified**.

---

## 5. Exact symbols imported by `HapticsModule.kt` and `ClipboardModule.kt`

### `expo/packages/expo-haptics/android/src/main/java/expo/modules/haptics/HapticsModule.kt` (l.3-20) — **verified**
- **expo-modules-core (`expo.modules.*`)**: *none* in this file.
- **v2 runtime**: `io.github.expo.modules.v2.ExpoModule`, `io.github.expo.modules.v2.JS`, `io.github.expo.modules.v2.Module`, `io.github.expo.modules.v2.react.androidContext`, `io.github.expo.modules.v2.react.currentActivity`.
- Others: `android.*`, `kotlinx.coroutines.Dispatchers`, `kotlinx.coroutines.withContext`, local types `expo.modules.haptics.arguments.*`.
- Rest of the module: `arguments/HapticsExceptions.kt:3` imports **`expo.modules.kotlin.exception.CodedException`** (expo-modules-core); `arguments/HapticsTypes.kt:6` imports `io.github.expo.modules.v2.Enumerable`.

### `expo/packages/expo-clipboard/android/src/main/java/expo/modules/clipboard/ClipboardModule.kt` (l.3-18) — **verified**
- **expo-modules-core**: `expo.modules.core.utilities.ifNull` (pure Kotlin, `expo-modules-core/android/src/main/java/expo/modules/core/utilities/KotlinUtilities.kt:12`), `expo.modules.kotlin.exception.CodedException`.
- **v2 runtime**: `io.github.expo.modules.v2.Enumerable`, `.Event`, `.ExpoModule`, `.JS`, `.Module`, `.Record`, `io.github.expo.modules.v2.react.androidContext`, `io.github.expo.modules.v2.react.reactContextOrNull`.
- Others: `android.content.*`, `kotlinx.coroutines.Dispatchers`, `withContext`, `java.io.File`.
- Rest of the module: `ClipboardEventEmitter.kt:7-9` imports **`com.facebook.react.bridge.LifecycleEventListener`**, **`com.facebook.react.bridge.ReactContext`**, `expo.modules.core.utilities.ifNull`; `ClipboardExceptions.kt:3` → `CodedException`; `ClipboardImage.kt:12`, `ClipboardOptions.kt:4-5` → `v2.Record`, `v2.Enumerable`; `build.gradle:20` → `implementation 'com.facebook.react:react-android'`.

**Neither** of them imports `ModuleDefinition`, `AsyncFunction`, `Function`, `Name`, `AppContext`, or the legacy `Promise` — **verified**.

---

## 6. Feasibility verdicts (Android)

### (A) Compile Android `expo-modules-core` against NitroUI with RN stubs
- **Kotlin**: you can put `react-android` (classes only) on the classpath and build a pure-JVM `ReactApplicationContext(appContext)`: its constructor only calls `ContextWrapper(...)` + collections; `onHostResume(activity)` sets `mCurrentActivity` and notifies the `LifecycleEventListener`s; `ReactMarker.logMarker` only touches native code if `ReactNativeJniCommonSoLoader.isInitialized()` — ([cache] `react-android-0.89.0-rc.0` bytecode `ReactContext.<init>`, `onHostResume`, `ReactMarker`) — **verified** for rc.0; overall safety **assumed**. But the AAR ships `libreactnative.so` (24 MB/ABI), `libjsi.so`, `libfbjni.so`, which must be excluded from packaging or they conflict with NitroUI's `jsi` — **verified** (AAR listing) / conflict **assumed**.
- **C++**: impossible "as is" — depends on compiled symbols from `libreactnative.so` (`LongLivedObjectCollection`, `RuntimeSchedulerBinding`, `ReadableNativeMap`/`WritableNativeMap`, Fabric forced by `RN_FABRIC_ENABLED=1`). The CMake files (`common.cmake`, `main.cmake`) must be patched and these symbols stubbed/reimplemented, and `catalystInstance.runtimeExecutor` must be provided (`MainRuntime.kt:100`) — **verified** (dependencies) / effort **assumed**.
- Effort: **6–10+ weeks** for a robust non-view prototype; **poor maintenance**: a fork of ~18k lines of Kotlin + ~11k lines of C++ to re-patch on every SDK, while Expo is actively moving code to v2. Not recommended.

### (B) Reimplement the `Module`/`ModuleDefinition` DSL in Kotlin on top of Nitro
- **No longer** relevant for Haptics/Clipboard (v2). Still useful for legacy modules: in the vendor tree, `expo-constants`, `expo-localization`, `expo-notifications`, `expo-store-review`, `expo-crypto` (`aes/AesCryptoModule.kt`) — **verified** (grep `ModuleDefinition`); 8 packages are already v2 (application, battery, clipboard, crypto, device, haptics, keep-awake, sharing) — **verified**.
- Surface to cover: `ModuleDefinitionBuilder` (16 functions), `ObjectDefinitionBuilder` (47), `functions/` 813 lines, `types/` 4,051 lines of converters, `records/` 512, `events/` 245, `sharedobjects/` 391 — **verified** (wc). Effort **4–8 weeks** for a non-view subset; maintenance: tracking a legacy API that the v2 migration is gradually making obsolete → diminishing value. Only worth doing in a targeted way (high-demand legacy modules).

### (C) Codegen to Nitro specs
- Possible from the v2 annotations (`@JS`, `@Record`, `Enumerable`, `@Event`), which are statically analyzable, or from the JS `.d.ts` files: generate `*.nitro.ts` + Kotlin HybridObjects (nitrogen/fbjni) that delegate to the Expo classes. But `androidContext`/`currentActivity`, `CodedException`, `suspend` → `Promise`, and `event<T>(onStart/onStop)` events still have to be satisfied. Effort **4–8 weeks** + a generation step per module; two sources of truth (generated spec vs module) and drift on every change to the v2 API — **assumed**. Fallback plan if (D) fails.

### (D) **Recommended** — host the Expo Modules v2 runtime as is
Principle (all **assumed** until a PoC compiles):
1. A Nitro compat package (bare `nitro.json` + minimal nitrogen) whose `android/nitro-ui.gradle` adds `api("io.github.expo:expo-modules-v2-react:<v>")`, kolibri, applies the v2 compiler plugin to `:runtime`, and adds the `src/main/java` of the installed Expo modules (or better: consumes them as published AARs, cf. `publication` in `expo-module.config.json`, to get manifest/res).
2. `android/nitro-ui.cmake` compiles the v2 C++ zip as a **separate SHARED target** (its own `JNI_OnLoad`), linked against NitroUI's `jsi` (provide a fake `ReactAndroid::jsi` or rewrite the small `CMakeLists`).
3. An entry point that, on the JS thread (main), gets `jsi::Runtime*` (Nitro HybridObject or a NitroUI hook to be added upstream) and creates `AttachedRuntime(ptr, AsyncContext(NitroJSScheduler), "hermes", "expo", NitroExpoContext)` then `moduleRegistry.register(...)` (list via `discoveredExpoModules()`).
4. `NitroJSScheduler.post` → Nitro's `Dispatcher::runAsync` (drains microtasks + respects `_active`).
5. Minimal RN facade: either `react-android` *classes only* + `ReactExpoContext(ReactApplicationContext(app))` fed by `onHostResume/onHostPause(activity)` from a `NitroActivityInitializer` (Haptics **and** Clipboard sources unchanged, including `ClipboardEventEmitter`); or, cleaner, get Expo to define `androidContext/currentActivity` on a neutral Android `ExpoContext` (Haptics only uses those two).
6. An `expo-modules-core-lite` shim exposing `expo.modules.kotlin.exception.CodedException` (same FQN, inherits from `JavaScriptThrowable`) and `expo.modules.core.utilities.ifNull`, without pulling in all of `expo-modules-core`.

Effort: **Haptics PoC 1–2 weeks; robust integration 3–5 weeks** (Gradle/compiler plugin, manifest/res, JS shims `EventEmitter`/`SharedObject`). Maintenance: **good** overall — we consume Expo's official artifacts, an SDK upgrade = a version bump, and community contributions written in v2 work without a fork. Risks: (a) v2 is pre-1.0 and breaks quickly (0.2.5 → 0.2.7 → 0.3.1 within the same SDK; `expo-haptics/CHANGELOG.md:7` "`NoSuchMethodError` … built against Expo Modules v2 runtime 0.2.5") — **verified**; (b) coupling of the compiler plugin to the Kotlin version (`-2.4.20` vs NitroUI's Kotlin 2.2.0); (c) no runtime hook in NitroUI (upstream PR desirable); (d) legacy modules not covered → combine with targeted (B) if needed.

---

## 7. Open points to verify with a PoC
1. The `CMakeLists`/API of `expo-modules-v2-react` **0.3.1** (only 0.2.7 was inspected) and the existence of a compiler plugin for Kotlin 2.2.x.
2. The nitro-core 1.0-alpha mechanism to get `jsi::Runtime&` + `Dispatcher` from a module (sources missing from the vendor tree).
3. That `HERMES_BUILD_SHARED_JSI=ON` actually produces a `libjsi.so` that `libexpo-modules-v2.so` can share.
4. Behavior of `react-android` "classes only" in 0.89.0-rc.3 (no implicit native loading).
5. JS side: `requireNativeModule` / `EventEmitter` from `expo-modules-core` against the minimal `globalThis.expo` set up by v2.
