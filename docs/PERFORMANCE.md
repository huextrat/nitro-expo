# Performance

Does an Expo module called through nitro-expo perform like Nitro, like Expo, or worse than both? This page has the
measurements. The benchmark itself, and how to run it, is in [bench/README.md](../bench/README.md); the raw
results are in [bench/results/](../bench/results) (`bun bench/scripts/summarize.ts` rebuilds the tables below).

## Protocol

- **Three paths for the same empty native call**:
  - a Nitro HybridObject (Swift, Kotlin);
  - an Expo module (`bench/expo-bench`) loaded by nitro-expo into a NitroUI app;
  - the same Expo module in an Expo SDK 58 app on React Native 0.88 (`bench/expo-rn-app`), the reference.

  On iOS the Expo module comes in two styles: `@ExpoModule` macros (like expo-haptics) and the classic DSL (like
  expo-clipboard). On Android it uses Expo Modules v2.
- **Same Expo version on both sides**: the React Native app is pinned to `expo@58.0.23`, which uses
  `expo-modules-core` 58.0.30, like nitro-expo.
- **Same JS runner** (`bench/bench-harness`), Release builds with Hermes bytecode on both sides. Per measurement:
  one warm-up round, then 7 rounds, median cost per call; 200,000 sync calls and 5,000 sequential async calls
  (2,000 on Android). Each app is launched 5 times: tables show the median of the 5 medians, and the spread
  between launches in parentheses where it matters.
- **Machines**: iPhone 18 Pro Max simulator (iOS 27.2) and Android API 37 emulator (arm64), on one Apple Silicon
  Mac. Absolute values are indicative; the **relative** differences are the result.

## Cost per call

**iOS** (simulator, Release)

| Path | `noop()` | `add(a, b)` | async, no thread hop | async, thread hop | first module access |
|---|---:|---:|---:|---:|---:|
| Plain JS object (floor) | 16 ns | 20 ns | 0.2 µs | — | — |
| Nitro (Swift) | 34 ns | 41 ns | **0.3 µs** | 8.7 µs | 1.3 ms |
| **Expo macros, through nitro-expo** | **27 ns** | **35 ns** | **3.0 µs** | **3.0 µs** | 48 µs |
| Expo macros, on React Native | 25 ns | 45 ns | 3.2 µs | 3.1 µs | 71 µs |
| Expo classic DSL, through nitro-expo | 124 ns | 237 ns | 15.3 µs | 15.2 µs | 49 µs |
| Expo classic DSL, on React Native | 132 ns | 246 ns | 15.5 µs | 15.3 µs | 58 µs |

**Android** (emulator, Release; noisier)

| Path | `noop()` | `add(a, b)` | async, no thread hop | async, thread hop | first module access |
|---|---:|---:|---:|---:|---:|
| Plain JS object (floor) | 18 ns | 26 ns | 0.4 µs | — | — |
| Nitro (Kotlin) | 55 ns | 81 ns | **1.1 µs** | 14.0 µs (8.5–35) | 107 µs |
| **Expo v2, through nitro-expo** | **43 ns** | **63 ns** | 2.3 µs (1.9–5.2) | 9.6 µs (7.6–20) | 98 µs |
| Expo v2, on React Native | 56 ns | 65 ns | 2.6 µs (1.9–4.1) | 7.6 µs (6.7–15) | 784 µs |

"No thread hop": the promise is settled on the JS thread (Nitro `Promise.resolved`, an `@JS async` function
isolated to the JS thread, an Android `@JS suspend` function that does not suspend; the classic DSL always hops to
the module's queue). "Thread hop": `Promise.async`, `@JS(.concurrent)`, `withContext(Dispatchers.Default)`,
`.runOnQueue(.global())`.

## Start-up

Installing Expo's runtime into NitroUI's (native timer, 5 launches):

| iOS | Android |
|---:|---:|
| 13 ms (12–24) | 4.5 ms (2.7–17.6) |

Under React Native this cost is part of React Native's own start-up and was not isolated.

## Size

Release, arm64 only. These are not store sizes: no app thinning, and the NitroUI Android app was measured
without R8, unlike the Expo template (12.5 vs 4.2 MB of dex), so the last row is not a NitroUI vs React Native
comparison.

| | iOS (simulator `.app`, uncompressed) | Android (APK, uncompressed / compressed) |
|---|---:|---:|
| Empty NitroUI app (`create-nitro-ui@0.2.0`) | 19.4 MB | 37.8 / 29.7 MB |
| **+ nitro-expo** (Expo core, 3 modules, the benchmark) | **24.0 MB (+4.6)** | **38.7 / 30.4 MB (+0.9 / +0.7)** |
| Expo SDK 58 app on React Native, with the benchmark | 28.4 MB | 22.2 / 19.7 MB |

On iOS the added size is `expo-modules-core` and `expo-modules-jsi`, compiled from source. On Android the v2
runtime is small (`libexpo-modules-v2.so`, 0.4 MB) and the added Kotlin is 0.4 MB of dex.

## What this means

1. **nitro-expo adds no overhead of its own.** Expo modules run as fast as in an Expo app on React Native, sync
   and async, on both platforms (differences within the noise).
2. **Modern Expo modules are as fast as Nitro for sync calls.** iOS macros and Android v2 bind JSI directly. The
   classic DSL is about 4× slower, under React Native too.
3. **Nitro keeps the edge on async work that is already done**: a settled Nitro promise costs 0.3 µs, while
   every Expo async call creates a task and schedules it (3 µs or more, under React Native too). For async work
   that hops to another thread, Expo modules are as fast as Nitro or faster.
4. **Start-up is negligible**: 13 ms on iOS, 4.5 ms on Android.

## The iOS scheduler

The first version scheduled every Expo task through NitroUI's `Dispatcher::runAsync` (a turn of the main run
loop each time): async calls cost 6.0 µs, twice Expo's 3.2 µs under React Native. Draining Expo's tasks from a
JS microtask instead ([ARCHITECTURE.md](ARCHITECTURE.md#scheduling)) brought them to 3.0 µs. The earlier runs
are kept as `bench-ios-nitroui-mainqueue-run*.txt`:

| iOS, Release | Main queue | Microtask | Expo on React Native |
|---|---:|---:|---:|
| Expo macros, async no hop | 6.0 µs | **3.0 µs** | 3.2 µs |
| Expo macros, async hop | 6.0 µs | **3.0 µs** | 3.1 µs |
| Expo classic DSL, async | 16.5 µs | 15.3 µs | 15.5 µs |

## Notes from the measurements

- **Android async iterations.** nitro-core's Kotlin `Promise` keeps one JNI global reference per settled promise
  until it is destroyed: 40,000 promises in a burst overflow ART's table and end the process, hence 2,000 async
  iterations on Android, for both apps.
- **No "thread hop" JS floor.** On React Native, `setTimeout(0)` waits for the next frame (about 16 ms), so a JS
  baseline for that column would have meant nothing.
- **R8.** These measurements were made before the example app enabled R8 for Android Release builds.
