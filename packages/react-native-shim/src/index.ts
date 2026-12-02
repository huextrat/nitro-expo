// Only what the JS of supported Expo modules imports from `react-native`. Anything else fails at bundle
// time, on purpose: a module that needs more is not supported yet.

import { Linking as NitroLinking } from 'nitro-ui-core'
import { processColor as nitroProcessColor } from 'nitro-ui-renderer'

// Used by: expo-clipboard (ExpoClipboardPasteButton), expo-constants (Constants), expo-store-review,
// expo-web-browser.
export { Platform } from 'nitro-ui-core'

// Used by: expo-constants, which looks for the Expo dev launcher (`NativeModules.EXDevLauncher`). There are
// no React Native native modules in a NitroUI app.
export const NativeModules: Record<string, any> = {}

// Used by: expo-store-review, to open the store page when the native review prompt is unavailable (not the
// case on iOS), and expo-web-browser, which listens for the auth redirect on Android and web. NitroUI cannot
// tell in advance whether a URL can be opened: `canOpenURL` resolves `true` and `openURL` rejects when no app
// can open it. NitroUI does not report incoming URLs, so `addEventListener` never calls the listener.
export const Linking = {
  canOpenURL: async (_url: string): Promise<boolean> => true,
  openURL: (url: string): Promise<void> => NitroLinking.openURL(url),
  addEventListener: (_type: 'url', _listener: (event: { url: string }) => void) => ({ remove() {} }),
}

// Used by: expo-web-browser (toolbar and control colors). Same contract as React Native's processColor: the
// 0xAARRGGBB number that Expo's native color conversion reads, `undefined` for a missing or invalid color.
// NitroUI's own processColor returns 0xRRGGBBAA, hence the rotation.
export function processColor(color: number | string | null | undefined): number | null | undefined {
  if (color === null || color === undefined) return color
  let rgba: number
  try {
    rgba = nitroProcessColor(color)
  } catch {
    return undefined
  }
  return ((rgba << 24) | (rgba >>> 8)) >>> 0
}

// Used by: expo-sharing's `useIncomingShare`, to refresh incoming shares when the app comes back to the
// foreground. NitroUI has no app state API, so the state is always `active` and no change is reported;
// incoming shares also need Expo's share extension setup, which NitroUI apps do not have.
type AppStateStatus = 'active' | 'background' | 'inactive'
export const AppState = {
  currentState: 'active' as AppStateStatus,
  addEventListener: (_type: 'change', _listener: (state: AppStateStatus) => void) => ({ remove() {} }),
}
