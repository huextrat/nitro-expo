# @nitro-expo/react-native

Part of [nitro-expo](https://github.com/huextrat/nitro-expo), which runs Expo modules, unchanged, inside
[NitroUI](https://nitro-ui.com) apps.

Stands in for `react-native` for the Expo module packages whose JS imports a few React Native helpers.
It exports only what the supported modules use (`Platform` and `Linking`, from `nitro-ui-core`, `processColor`,
plus an inert `AppState` and `NativeModules`); anything else fails at bundle time, on purpose.

Do not install it by hand: `nitro-expo setup` adds it to your app under the name `react-native`, at the same version
as `nitro-expo`:

```bash
bunx nitro-expo setup
```

See the [nitro-expo README](https://github.com/huextrat/nitro-expo#readme) for the supported modules and
platforms.
