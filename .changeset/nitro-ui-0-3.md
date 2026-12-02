---
'nitro-expo': minor
'@nitro-expo/expo': minor
'@nitro-expo/expo-modules-core': minor
'@nitro-expo/react-native': minor
---

NitroUI 0.3 support: `nitro-expo setup` applies its `nitro-ui-cli` and `nitro-ui-bundler` patches for 0.3.0 too (NitroUI 0.2 keeps working). It now reads the NitroUI version the app declares, so it can run right after a NitroUI upgrade, and it replaces the patches of the previous version. To move an app to NitroUI 0.3: bump the `nitro-ui-*` packages, run `bunx nitro-expo@latest setup`, `bun install`, then `bun run nitro-ui prepare --clean`.
