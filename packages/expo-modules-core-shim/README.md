# @nitro-expo/expo-modules-core

Part of [nitro-expo](https://github.com/huextrat/nitro-expo), which runs Expo modules, unchanged, inside
[NitroUI](https://nitro-ui.com) apps.

Stands in for the JS side of `expo-modules-core`: the public API that Expo module packages import
(`requireNativeModule`, `EventEmitter`, `NativeModule`, `CodedError`...), backed by the `globalThis.expo` object
that nitro-expo installs natively.

Do not install it by hand: `nitro-expo setup` adds it to your app under the name `expo-modules-core`, at the same version
as `nitro-expo`:

```bash
bunx nitro-expo@beta setup
```

See the [nitro-expo README](https://github.com/huextrat/nitro-expo#readme) for the supported modules and
platforms.
