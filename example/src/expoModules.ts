// The Expo modules this app can call, each with a few actions. A module's native part is looked up in
// `globalThis.expo.modules` before its package is imported: on Android, nitro-expo only builds Expo
// Modules v2, so some modules exist on one platform only (see compatibility.json).

export type ModuleAction = {
  label: string
  run: () => Promise<unknown>
}

export type ExpoModuleDemo = {
  /** npm package name, also the route parameter. */
  id: string
  /** Name of its native module in `globalThis.expo.modules`. */
  nativeName: string
  summary: string
  actions: ModuleAction[]
}

const expoModules = () => (globalThis as { expo?: { modules?: Record<string, unknown> } }).expo?.modules

export const isAvailable = (demo: ExpoModuleDemo) => expoModules()?.[demo.nativeName] != null

export const registeredNativeModules = () => Object.keys(expoModules() ?? {}).sort()

export const demos: ExpoModuleDemo[] = [
  {
    id: 'expo-haptics',
    nativeName: 'ExpoHaptics',
    summary: 'Taptic Engine feedback on iOS, vibration effects on Android.',
    actions: [
      { label: 'impactAsync(Heavy)', run: async () => { const Haptics = await import('expo-haptics'); return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy) } },
      { label: 'notificationAsync(Success)', run: async () => { const Haptics = await import('expo-haptics'); return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success) } },
      { label: 'selectionAsync()', run: async () => (await import('expo-haptics')).selectionAsync() },
    ],
  },
  {
    id: 'expo-application',
    nativeName: 'ExpoApplication',
    summary: 'Identifiers and versions of the running app.',
    actions: [
      { label: 'applicationId and versions', run: async () => { const Application = await import('expo-application'); return `${Application.applicationId} ${Application.nativeApplicationVersion} (build ${Application.nativeBuildVersion})` } },
      // On iOS this goes through the module's Objective-C half (EXProvisioningProfile).
      { label: 'getIosApplicationReleaseTypeAsync()', run: async () => (await import('expo-application')).getIosApplicationReleaseTypeAsync() },
    ],
  },
  {
    id: 'expo-clipboard',
    nativeName: 'ExpoClipboard',
    summary: 'Reads and writes the system clipboard, and reports changes.',
    actions: [
      { label: 'setStringAsync(…)', run: async () => (await import('expo-clipboard')).setStringAsync(`hello from NitroUI ${Date.now()}`) },
      { label: 'getStringAsync()', run: async () => (await import('expo-clipboard')).getStringAsync() },
      { label: 'hasStringAsync()', run: async () => (await import('expo-clipboard')).hasStringAsync() },
    ],
  },
  {
    id: 'expo-constants',
    nativeName: 'ExponentConstants',
    summary: 'Device and system constants. expoConfig is empty: NitroUI apps have no Expo app config.',
    actions: [
      { label: 'deviceName, executionEnvironment', run: async () => { const { default: Constants } = await import('expo-constants'); return `${Constants.deviceName}, ${Constants.executionEnvironment}` } },
      { label: 'systemFonts', run: async () => `${(await import('expo-constants')).default.systemFonts.length} fonts` },
      { label: 'getWebViewUserAgentAsync()', run: async () => (await import('expo-constants')).default.getWebViewUserAgentAsync() },
    ],
  },
  {
    id: 'expo-crypto',
    nativeName: 'ExpoCrypto',
    summary: 'Digests and random values.',
    actions: [
      { label: 'digestStringAsync(SHA256)', run: async () => { const Crypto = await import('expo-crypto'); return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, 'nitro-expo') } },
      { label: 'randomUUID()', run: async () => (await import('expo-crypto')).randomUUID() },
    ],
  },
  {
    id: 'expo-device',
    nativeName: 'ExpoDevice',
    summary: 'Model, operating system and device type.',
    actions: [
      { label: 'modelName, osName, osVersion', run: async () => { const Device = await import('expo-device'); return `${Device.modelName}, ${Device.osName} ${Device.osVersion}` } },
      { label: 'getDeviceTypeAsync()', run: async () => (await import('expo-device')).getDeviceTypeAsync() },
    ],
  },
  {
    id: 'expo-battery',
    nativeName: 'ExpoBattery',
    summary: 'Battery level and charging state. The simulator has no battery: -1 and UNKNOWN, as in Expo.',
    actions: [
      { label: 'getBatteryLevelAsync()', run: async () => (await import('expo-battery')).getBatteryLevelAsync() },
      { label: 'getBatteryStateAsync()', run: async () => (await import('expo-battery')).getBatteryStateAsync() },
    ],
  },
  {
    id: 'expo-keep-awake',
    nativeName: 'ExpoKeepAwake',
    summary: 'Keeps the screen on.',
    actions: [
      { label: 'activateKeepAwakeAsync()', run: async () => (await import('expo-keep-awake')).activateKeepAwakeAsync('nitro-expo-demo') },
      { label: 'deactivateKeepAwake()', run: async () => (await import('expo-keep-awake')).deactivateKeepAwake('nitro-expo-demo') },
      { label: 'isAvailableAsync()', run: async () => (await import('expo-keep-awake')).isAvailableAsync() },
    ],
  },
  {
    id: 'expo-store-review',
    nativeName: 'ExpoStoreReview',
    summary: 'Asks the user to rate the app with the system review prompt.',
    actions: [
      { label: 'isAvailableAsync()', run: async () => (await import('expo-store-review')).isAvailableAsync() },
      { label: 'hasAction()', run: async () => (await import('expo-store-review')).hasAction() },
      { label: 'requestReview()', run: async () => (await import('expo-store-review')).requestReview() },
    ],
  },
  {
    id: 'expo-sharing',
    nativeName: 'ExpoSharing',
    summary: 'Opens the system share sheet.',
    actions: [
      { label: 'isAvailableAsync()', run: async () => (await import('expo-sharing')).isAvailableAsync() },
      { label: 'shareAsync(link)', run: async () => (await import('expo-sharing')).shareAsync('https://expo.dev') },
    ],
  },
]
