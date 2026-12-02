# @nitro-expo/expo

Part of [nitro-expo](https://github.com/huextrat/nitro-expo), which runs Expo modules, unchanged, inside
[NitroUI](https://nitro-ui.com) apps.

Stands in for the `expo` package: it re-exports `expo-modules-core` (that is,
`@nitro-expo/expo-modules-core`) and never imports React Native.

Do not install it by hand: `nitro-expo setup` adds it to your app under the name `expo`, at the same version
as `nitro-expo`:

```bash
bunx nitro-expo@beta setup
```

See the [nitro-expo README](https://github.com/huextrat/nitro-expo#readme) for the supported modules and
platforms.
