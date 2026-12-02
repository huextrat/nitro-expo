// Only what the JS of supported Expo modules imports from `react-native`. Anything else fails at bundle
// time, on purpose: a module that needs more is not supported yet.

// Used by: expo-clipboard (ExpoClipboardPasteButton), expo-constants (Constants).
export { Platform } from 'nitro-ui-core'

// Used by: expo-constants, which looks for the Expo dev launcher (`NativeModules.EXDevLauncher`). There are
// no React Native native modules in a NitroUI app.
export const NativeModules: Record<string, any> = {}

// Used by: expo-sharing's `useIncomingShare`, to refresh incoming shares when the app comes back to the
// foreground. NitroUI has no app state API, so the state is always `active` and no change is reported;
// incoming shares also need Expo's share extension setup, which NitroUI apps do not have.
type AppStateStatus = 'active' | 'background' | 'inactive'
export const AppState = {
  currentState: 'active' as AppStateStatus,
  addEventListener: (_type: 'change', _listener: (state: AppStateStatus) => void) => ({ remove() {} }),
}
