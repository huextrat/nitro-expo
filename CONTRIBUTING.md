# Contributing to nitro-expo

Thanks for helping. This guide explains how the project is built and how to make the most common changes.
For how to use nitro-expo in an app, see the [README](README.md). How each piece works, and why, is in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## The idea in one paragraph

nitro-expo does not reimplement Expo. It **compiles the published Expo sources unchanged**
(`expo-modules-core`, `expo-modules-jsi`, the Expo Modules v2 runtime on Android, and each module) against
NitroUI's Hermes, and only supplies the **boundary with React Native**: a few inert declarations of React
Native types, five replacement files for view and TurboModule code, and a small host that hands NitroUI's
JS runtime to Expo through Expo's public APIs (`AppContext.setRuntime` on iOS, `AttachedRuntime` on
Android). Every difference from Expo is declared in a JSON file, with its reason.

## Repository layout

```
packages/
  nitro-expo/                          the NitroUI module (nitro.json, "bare") and the CLI
    cli/index.ts                       `nitro-expo setup` (configure an app) and `nitro-expo link`
    scripts/link.ts                    finds the app's Expo modules, links their sources, writes the build manifests
    compatibility.json                 per module and platform: supported / untested / unsupported (drives link and the README)
    src/                               JS: ExpoHost.nitro.ts (Nitro spec), install.ts (first import of the app)
    cpp/                               HybridExpoHost: raw JSI method `install`, iOS task scheduler
    ios/ExpoHost.swift                 creates Expo's AppContext for each JS runtime
    Package.template.swift             SwiftPM manifest template: one target per Expo module
    expo/ExpoModulesCoreHeaders/       replaces the "ExpoModulesCoreHeaders" package Expo generates
      Package.template.swift           targets: React (stub), ExpoModulesCore(ObjC), macros
      core-sources.json                which expo-modules-core files are compiled, and why
      umbrella.json                    Objective-C headers exposed to expo-modules-core's Swift
      shims/React                      inert stand-ins for the ~25 React Native symbols the core names
      overlay/objc                     5 replacements for React Native-bound .mm files (Fabric views, RCTHost...)
    expo/ExpoModulesJSI/               expo-modules-jsi, a separate package as upstream
      Package.template.swift           targets: jsi, ExpoModulesJSI-Cxx, ExpoModulesJSI
      shims/jsi                        re-exports HermesJSI under the name `jsi`, plus the JSI API level
    android/
      nitro-ui.gradle                  applied by NitroUI to its :runtime library: Expo Modules v2 (Maven),
                                       Kotlin compiler plugin, module sources, manifests, dependencies, R8 rules
      nitro-ui.cmake                   builds libexpo-modules-v2.so (Expo's C++) against NitroUI's jsi
      core-sources.json                the few expo-modules-core files compiled for Android, and why
      proguard-rules.pro               R8 rules for what the host's C++ calls by name
      src/main/java/.../nitroexpo      NitroExpoHost (AttachedRuntime, activity initializer), NitroJSScheduler
      src/main/cpp                     JNI bridge: install, task posting, runtime teardown
      shims/react                      4 Java stand-ins for React Native types Expo names
    patches/                           nitro-ui-cli patch (iOS 16.4), copied into apps by `setup`
  expo-modules-core-shim/              @nitro-expo/expo-modules-core: the JS API of expo-modules-core
  expo-shim/                           @nitro-expo/expo: re-exports the previous one
  react-native-shim/                   @nitro-expo/react-native: only what Expo module JS imports (Platform, Linking...)
example/                               NitroUI app that calls every supported module
bench/                                 Release benchmark (see bench/README.md)
docs/                                  ARCHITECTURE.md (how it works) and PERFORMANCE.md (measurements)
```

`link.ts` generates everything under `expo/<module>`, `expo/objc/`, `expo/*/upstream`,
`include/`, `generated/`, `android/generated/` and the `Package.swift` files. They are git-ignored.

## Develop with the example app

Requirements: Bun, Xcode 27 (iOS), JDK 17 and Android NDK 29.0.14206865 (Android, as NitroUI requires).

```bash
cd example
bun install                                   # runs `nitro-expo link` then `nitro-ui prepare`
bun run nitro-ui start                        # dev server
bun run ios --device <simulator-udid>         # or: bun run android --device <adb-serial>
```

The example uses the local packages: `nitro-expo` is a workspace package and the three stand-ins are linked
under the names `expo`, `expo-modules-core` and `react-native`. Its Expo tab calls every supported module
("Check modules") and can reload the JS runtime.

After changing `packages/nitro-expo` (sources, templates, compatibility.json), run
`bunx nitro-expo link && bun run nitro-ui prepare` in `example/`, then rebuild.

## Add support for an Expo module

1. In `example/`: `bun add expo-xxx@<version>`. Take the version from `bundledNativeModules.json` of the
   Expo SDK release that matches nitro-expo's `expo-modules-core` (see `compatibility.json`).
2. Set its status to `supported` in `packages/nitro-expo/compatibility.json` for the platform you are
   testing, or list it in the app's `"nitroExpo": { "include": [...] }` while you work.
3. `bunx nitro-expo link && bun run nitro-ui prepare`, then build. If the build fails, find the symptom in
   the table below and fix it **in the layer**, never in the module's sources.
4. Add the module to `example/src/expoModules.ts`, with a few actions that call its API: the example's Expo
   tab lists it, and its screen runs them. Mark the actions that open system UI `interactive`, and the ones
   that exist on one platform with `platform`. Run it on both platforms.
5. Record what you checked in `compatibility.json` (`version`, `checked`, `notes`), then regenerate the
   README table: `bun packages/nitro-expo/scripts/compat-table.ts`, and add a changeset (`bun changeset`).

| Symptom | Where to fix it |
|---|---|
| `cannot find 'RCTFoo'` (iOS) | `expo/ExpoModulesCoreHeaders/shims/React`: declare the symbol with an inert implementation and a comment naming the Expo file that uses it |
| An Expo `.mm` file includes React Native C++ (Fabric, TurboModule) | `expo/ExpoModulesCoreHeaders/overlay/objc`, plus an `$overlays` entry in `core-sources.json` |
| A new Expo Swift file depends on React Native | try a stub first; otherwise exclude it in `core-sources.json`, with the reason |
| Unresolved JS import (`UNRESOLVED_IMPORT` / `MISSING_EXPORT`) | the matching stand-in in `packages/*-shim`; export only what modules use |
| A module with Objective-C sources | supported when its `spm.config.json` declares an `objc` target (link.ts generates it); otherwise link.ts stops with a message |
| Android: `Unresolved reference` to a third-party library | the module declares it in its `android/build.gradle`; check that link.ts copied it into `android/generated/expo.json` (`dependencies`), else extend `gradleDependencies` |
| Android: `Unresolved reference` to `expo.modules.*` | add the expo-modules-core file, unchanged, to `android/core-sources.json`, with its reason |
| Android: `Unresolved reference` to `com.facebook.react.*` | `android/shims/react`, same rule as the iOS stubs |
| Android release (R8): a module call fails | Expo's own R8 rules (`expo-modules-core/android/proguard-rules.pro`, passed on unchanged) or `android/proguard-rules.pro` |
| link.ts: "skipped: legacy expo-modules-core API" | the npm release still uses the legacy Android API, which needs React Native: not supported, wait for its Expo Modules v2 release |

## Upgrade to a new Expo release

1. Bump `expo-modules-core-native` in `packages/nitro-expo/package.json` and the modules in `example/`.
   Android follows the Expo Modules v2 version that expo-modules-core pins (link.ts reads it). Check that
   `android/nitro-ui.cmake` still mirrors the `CMakeLists.txt` of Expo's C++ zip.
2. `link`, `prepare`, build. Compiler errors list exactly the new symbols or files.
3. Update `core-sources.json`, `umbrella.json` and the stubs; every addition keeps its reason.
4. Run the example: in the Expo tab, "Run all checks" calls every non-interactive action of every module
   available on the platform. Run the benchmark too if a hot path changed, then update `compatibility.json`.

For reference, moving from expo-modules-core 58.0.26 to 58.0.30 took three adjustments, and moving to 58.2.0
one: building expo-modules-jsi as a package of its own (`expo/ExpoModulesJSI`).

## Upgrade to a new NitroUI release

1. Bump the `nitro-ui-*` packages in `example/package.json` and run `bun run nitro-ui upgrade --json` in
   `example/` for native migrations.
2. Port the two patches: run `bun patch nitro-ui-cli@<version>` and `bun patch nitro-ui-bundler@<version>`
   in `example/`, make the same changes as in the previous version's patches, commit them with
   `bun patch --commit`, and copy the new files to `packages/nitro-expo/patches/` (keep the old ones for apps
   still on the previous version). If NitroUI fixed what a patch works around, drop it instead.
3. `bun run nitro-ui prepare --clean` (stale native build state fails the Android build), build both
   platforms and run "Run all checks" in the example's Expo tab.

## Before opening a pull request

- `bun run check` (from the repository root): the README compatibility table matches `compatibility.json`.
  CI runs the same check, plus Android and iOS builds of the example.
- `bun changeset` if you changed something under `packages/`: describe it for the changelog. See
  [RELEASING.md](RELEASING.md).

## Rules

- Never modify Expo or NitroUI sources. The only exception is the documented NitroUI patch in
  `packages/nitro-expo/patches`, to drop once NitroUI supports iOS 16.4 apps.
- Every stub, overlay and exclusion names the Expo file that needs it.
- Nothing fails silently: what is not supported logs or throws an explicit error.
- English only, in code, comments and docs.
- Licenses: Expo, React Native and NitroUI are MIT. Keep their notices in any binary distribution.
