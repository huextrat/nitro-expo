# nitro-expo

Use Expo modules in [NitroUI](https://nitro-ui.com) apps. `import * as Haptics from 'expo-haptics'` works the
same as in an Expo app, on iOS and Android, with the module's code left unchanged.

> **Status: early (0.1).** Supports Expo SDK 58 with NitroUI 0.2. Verified on the iOS simulator and the
> Android emulator, in Debug and Release builds, not yet on physical devices. Native views are not supported.

## Compatibility

<!-- compatibility-table:start -->
Expo SDK 58 (expo-modules-core 58.0.30). Generated from
[`packages/nitro-expo/compatibility.json`](packages/nitro-expo/compatibility.json), which also decides what
`nitro-expo link` builds.

| Module (tested version) | iOS | Android | Notes |
|---|---|---|---|
| [expo-application](https://docs.expo.dev/versions/latest/sdk/application/) 58.1.2 | ✅ Supported | ✅ Supported |  |
| [expo-haptics](https://docs.expo.dev/versions/latest/sdk/haptics/) 58.0.7 | ✅ Supported | ✅ Supported |  |
| [expo-battery](https://docs.expo.dev/versions/latest/sdk/battery/) 58.0.4 | ✅ Supported | ❌ Not supported | Android: Legacy Android module API on npm (migrated to Expo Modules v2 in Expo's repository, not yet published). |
| [expo-clipboard](https://docs.expo.dev/versions/latest/sdk/clipboard/) 58.0.4 | ✅ Supported | ❌ Not supported | iOS: The ClipboardPasteButton view is not supported (no native views). Android: The npm release still uses the legacy Android module API, which needs React Native. Expo has migrated it to Expo Modules v2 in its repository; it will work once that is published. |
| [expo-crypto](https://docs.expo.dev/versions/latest/sdk/crypto/) 58.0.9 | ✅ Supported | ❌ Not supported | Android: Mixes Expo Modules v2 with the legacy Android module API (AES module). |
| [expo-device](https://docs.expo.dev/versions/latest/sdk/device/) 58.0.5 | ✅ Supported | ❌ Not supported | Android: Legacy Android module API on npm (migrated to Expo Modules v2 in Expo's repository, not yet published). |
| [expo-keep-awake](https://docs.expo.dev/versions/latest/sdk/keep-awake/) 58.0.4 | ✅ Supported | ❌ Not supported | Android: Legacy Android module API on npm (migrated to Expo Modules v2 in Expo's repository, not yet published). |
| [expo-constants](https://docs.expo.dev/versions/latest/sdk/constants/) | 🟡 Not tested yet | ❌ Not supported | iOS: Has Objective-C sources and reads the app manifest that Expo's build tooling generates. Android: Legacy Android module API. |
| [expo-sharing](https://docs.expo.dev/versions/latest/sdk/sharing/) | 🟡 Not tested yet | ❌ Not supported | Android: Legacy Android module API on npm (migrated to Expo Modules v2 in Expo's repository, not yet published). |
| [expo-store-review](https://docs.expo.dev/versions/latest/sdk/storereview/) | 🟡 Not tested yet | ❌ Not supported | iOS: Its JavaScript imports expo-constants and React Native's Linking, which need shims. Android: Legacy Android module API. |
| [expo-localization](https://docs.expo.dev/versions/latest/sdk/localization/) | ❌ Not supported | ❌ Not supported | iOS: Imports React Native's RCTI18nUtil (right-to-left layout), which has no NitroUI equivalent yet. Android: Legacy Android module API. |
| [expo-notifications](https://docs.expo.dev/versions/latest/sdk/notifications/) | ❌ Not supported | ❌ Not supported | iOS: Needs app delegate subscribers, permission flows and the task manager. Android: Legacy Android module API, Firebase services and receivers. |
<!-- compatibility-table:end -->

**Why do most modules not work on Android yet?** Expo is moving its Android modules to a new runtime,
*Expo Modules v2*, which runs without React Native. nitro-expo hosts that runtime. Modules whose npm release
still uses the previous Android API depend on React Native internals and cannot run in a NitroUI app. Expo has
already migrated several of them in its repository (clipboard, device, battery, keep-awake, sharing); they will
work once Expo publishes those versions. iOS has no such split: both Expo module styles work.

Native views (for example `ClipboardPasteButton`) are not supported on either platform: importing a module
that declares one is fine, rendering the view logs a warning and renders nothing.

## Quick start

From the root of a NitroUI app (`bunx create-nitro-ui`):

```bash
bunx nitro-expo setup
```

```bash
bun add expo-haptics@58.0.7
```

Then build as usual (`bun run ios`, `bun run android`) and use the module as in any Expo app:

```tsx
import * as Haptics from 'expo-haptics'

await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)
```

Pick module versions from the Expo SDK 58 release, as listed in the compatibility table. Newer SDKs are not
supported yet.

### What `nitro-expo setup` changes

It runs once, only adds what is missing, and prints every change:

| Change | Why |
|---|---|
| Adds `nitro-expo` and three small packages under the names `expo`, `expo-modules-core` and `react-native` | Expo module packages import those names; in a NitroUI app they resolve to stand-ins backed by NitroUI |
| Sets `postinstall` to `nitro-expo link && nitro-ui prepare` | `nitro-expo link` prepares the native build from your Expo modules before NitroUI's own step |
| `bunfig.toml`: `[install] peer = false` | Expo packages list React Native as a peer dependency; it must never be installed |
| iOS deployment target 16.4, and a one-line patch of `nitro-ui-cli` | Expo's Swift code needs iOS 16.4; NitroUI 0.2 generates its app package for iOS 16.0 |
| `import 'nitro-expo/install'` as the first line of `src/index.tsx` | Starts Expo's runtime before any Expo module loads |

Setup stops if your app already depends on the real `expo` or `react-native`.

### Choosing modules

`nitro-expo link` builds every Expo module in your dependencies that is marked supported for the platform,
and prints what it did:

```
expo-haptics
  iOS:     linked
  Android: linked
expo-device
  iOS:     linked
  Android: skipped (unsupported): Legacy Android module API on npm (...)
```

To try a module that is not tested yet, or to leave one out, add this to your app's `package.json`:

```json
"nitroExpo": { "include": ["expo-sharing"], "exclude": ["expo-crypto"] }
```

Expo modules of your own (local modules) are linked too, as long as they use the iOS module API or Expo
Modules v2 on Android.

### Requirements

- NitroUI 0.2 and Bun.
- iOS 16.4 or later (set by `setup`).
- Android: JDK 17 and NDK 29.0.14206865, as NitroUI requires.
- Android release builds with R8: NitroUI 0.2 itself needs keep rules (see
  [example/android/app/proguard-rules.pro](example/android/app/proguard-rules.pro)); nitro-expo ships its own.

## How it works

nitro-expo does not reimplement Expo. It compiles Expo's published native code unchanged against NitroUI's
Hermes engine and replaces only the parts that belong to React Native:

- **iOS**: `expo-modules-core` and `expo-modules-jsi` are built from source with Swift Package Manager. A
  small host hands NitroUI's JavaScript runtime to Expo through its public `AppContext.setRuntime` API. About
  25 React Native symbols get inert stand-ins, and 5 files tied to React Native views are replaced.
- **Android**: Expo Modules v2, which Expo publishes on Maven Central and designed to run without React
  Native, is attached to NitroUI's runtime through its public `AttachedRuntime` API.
- **JavaScript**: three small packages answer to the names `expo`, `expo-modules-core` and `react-native`,
  with the parts of their APIs that Expo module packages use.

Every deviation from Expo is declared in a JSON file with its reason, so moving to a new Expo release is a
recompile in which the compiler lists what changed. The full design, the decisions and every measurement are
in [docs/REPORT.md](docs/REPORT.md).

## Performance

Measured in Release builds on the simulator and emulator ([details](docs/REPORT.md), section 10):

| | iOS | Android |
|---|---|---|
| Synchronous call, Expo module through nitro-expo | 27 ns | 43 ns |
| Same call, same module in an Expo app on React Native | 25 ns | 56 ns |
| Same call, Nitro module | 33 ns | 55 ns |
| Async call, Expo module through nitro-expo | 3.0 µs | 2.3 µs |
| Same call in an Expo app on React Native | 3.2 µs | 2.6 µs |
| Starting Expo's runtime at app launch | 12 ms | 4.5 ms |

In short: Expo modules run as fast as they do in an Expo app, and modern Expo modules are as fast as Nitro
modules for synchronous calls. Nitro stays faster for async functions whose result is ready immediately.

## Known limitations

- No native views (Expo `requireNativeView` components).
- Importing a module that is not built for the current platform throws, as in Expo when a native module is
  missing: `Cannot find native module 'ExpoDevice'. nitro-expo did not build it for android...`. Load such
  modules only where they work, for example with `await import('expo-device')` behind a `Platform.OS` check.
- Android supports only modules published with Expo Modules v2 (see the table).
- Verified on simulators and emulators only.
- NitroUI 0.2 issues found along the way (not caused by nitro-expo): it needs keep rules for R8, and it
  sometimes recreates its Activity on the first launch after `adb install`, which it does not support.

## Use it from this repository

Until the packages are on npm, pack them and point `setup` at the tarballs:

```bash
for p in packages/*; do (cd "$p" && bun pm pack --destination ../../dist); done
cd /path/to/your-nitro-ui-app && bunx /path/to/nitro-expo/packages/nitro-expo/cli/index.ts setup --source /path/to/nitro-expo/dist
```

The [example app](example/) shows every supported module, including how to reload the JS runtime.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md): repository layout, how to add a module, how to move to a new Expo
release, and the rules (never modify Expo or NitroUI sources, English only).

## License

MIT. Expo, React Native and NitroUI are MIT licensed as well; keep their notices in binary distributions.
