// The Expo modules this app can call, each with a few actions. A module's native part is looked up in
// `globalThis.expo.modules` before its package is imported: on Android, nitro-expo only builds Expo
// Modules v2, so some modules exist on one platform only (see compatibility.json).

import { Platform } from 'nitro-ui-core'

export type ModuleAction = {
  label: string
  run: () => Promise<unknown>
  /** Opens system UI (a sheet, a picker, Face ID): left out of "Run all checks". */
  interactive?: boolean
  /** The only platform the API exists on. */
  platform?: 'ios' | 'android'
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

/** The module's actions that exist on this platform. */
export const actionsFor = (demo: ExpoModuleDemo) =>
  demo.actions.filter((action) => action.platform === undefined || action.platform === Platform.OS)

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
      { label: 'getIosApplicationReleaseTypeAsync()', run: async () => (await import('expo-application')).getIosApplicationReleaseTypeAsync(), platform: 'ios' },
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
      { label: 'requestReview()', run: async () => (await import('expo-store-review')).requestReview(), interactive: true },
    ],
  },
  {
    id: 'expo-sharing',
    nativeName: 'ExpoSharing',
    summary: 'Opens the system share sheet.',
    actions: [
      { label: 'isAvailableAsync()', run: async () => (await import('expo-sharing')).isAvailableAsync() },
      { label: 'shareAsync(link)', run: async () => (await import('expo-sharing')).shareAsync('https://expo.dev'), interactive: true },
    ],
  },
  {
    id: 'expo-brightness',
    nativeName: 'ExpoBrightness',
    summary: 'Screen brightness of the app and of the system.',
    actions: [
      { label: 'getBrightnessAsync()', run: async () => (await import('expo-brightness')).getBrightnessAsync() },
      { label: 'setBrightnessAsync(0.6)', run: async () => (await import('expo-brightness')).setBrightnessAsync(0.6) },
      { label: 'isAvailableAsync()', run: async () => (await import('expo-brightness')).isAvailableAsync() },
    ],
  },
  {
    id: 'expo-cellular',
    nativeName: 'ExpoCellular',
    summary: 'Cellular generation and carrier. The simulator has no carrier.',
    actions: [
      { label: 'getCellularGenerationAsync()', run: async () => (await import('expo-cellular')).getCellularGenerationAsync() },
      { label: 'getCarrierNameAsync()', run: async () => (await import('expo-cellular')).getCarrierNameAsync() },
    ],
  },
  {
    id: 'expo-network',
    nativeName: 'ExpoNetwork',
    summary: 'Network state and IP address.',
    actions: [
      { label: 'getNetworkStateAsync()', run: async () => (await import('expo-network')).getNetworkStateAsync() },
      { label: 'getIpAddressAsync()', run: async () => (await import('expo-network')).getIpAddressAsync() },
    ],
  },
  {
    id: 'expo-speech',
    nativeName: 'ExpoSpeech',
    summary: 'Text to speech.',
    actions: [
      { label: 'speak("Hello from NitroUI")', run: async () => (await import('expo-speech')).speak('Hello from NitroUI') },
      { label: 'getAvailableVoicesAsync()', run: async () => `${(await (await import('expo-speech')).getAvailableVoicesAsync()).length} voices` },
      { label: 'isSpeakingAsync()', run: async () => (await import('expo-speech')).isSpeakingAsync() },
    ],
  },
  {
    id: 'expo-secure-store',
    nativeName: 'ExpoSecureStore',
    summary: 'Encrypted key-value storage in the keychain.',
    actions: [
      {
        label: 'setItemAsync, getItemAsync, deleteItemAsync',
        run: async () => {
          const SecureStore = await import('expo-secure-store')
          const value = `secret-${Date.now()}`
          await SecureStore.setItemAsync('nitro-expo-demo', value)
          const read = await SecureStore.getItemAsync('nitro-expo-demo')
          await SecureStore.deleteItemAsync('nitro-expo-demo')
          return `${read === value ? 'read back' : 'MISMATCH'}, then deleted: ${await SecureStore.getItemAsync('nitro-expo-demo')}`
        },
      },
      { label: 'isAvailableAsync()', run: async () => (await import('expo-secure-store')).isAvailableAsync() },
    ],
  },
  {
    id: 'expo-local-authentication',
    nativeName: 'ExpoLocalAuthentication',
    summary: 'Face ID, Touch ID or the device passcode.',
    actions: [
      { label: 'hasHardwareAsync()', run: async () => (await import('expo-local-authentication')).hasHardwareAsync() },
      { label: 'isEnrolledAsync()', run: async () => (await import('expo-local-authentication')).isEnrolledAsync() },
      { label: 'supportedAuthenticationTypesAsync()', run: async () => (await import('expo-local-authentication')).supportedAuthenticationTypesAsync() },
      { label: 'authenticateAsync()', run: async () => (await import('expo-local-authentication')).authenticateAsync({ promptMessage: 'nitro-expo demo' }), interactive: true },
    ],
  },
  {
    id: 'expo-document-picker',
    nativeName: 'ExpoDocumentPicker',
    summary: 'Picks a file with the system document picker.',
    actions: [
      { label: 'getDocumentAsync()', run: async () => (await import('expo-document-picker')).getDocumentAsync(), interactive: true },
    ],
  },
  {
    id: 'expo-print',
    nativeName: 'ExpoPrint',
    summary: 'Prints, or renders HTML to a PDF file.',
    actions: [
      { label: 'printToFileAsync(html)', run: async () => (await (await import('expo-print')).printToFileAsync({ html: '<h1>Hello from NitroUI</h1>' })).uri.split('/').pop() },
      { label: 'printAsync(html)', run: async () => (await import('expo-print')).printAsync({ html: '<h1>Hello from NitroUI</h1>' }), interactive: true },
    ],
  },
  {
    id: 'expo-video-thumbnails',
    nativeName: 'ExpoVideoThumbnails',
    summary: 'Extracts an image from a video.',
    actions: [
      {
        label: 'getThumbnailAsync(remote video)',
        run: async () => {
          const { getThumbnailAsync } = await import('expo-video-thumbnails')
          const result = await getThumbnailAsync('https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/360/Big_Buck_Bunny_360_10s_1MB.mp4', { time: 1000 })
          return `${result.width}x${result.height}`
        },
      },
    ],
  },
  {
    id: 'expo-screen-capture',
    nativeName: 'ExpoScreenCapture',
    summary: 'Prevents screenshots and screen recording, and reports screenshots.',
    actions: [
      { label: 'isAvailableAsync()', run: async () => (await import('expo-screen-capture')).isAvailableAsync() },
      { label: 'preventScreenCaptureAsync()', run: async () => (await import('expo-screen-capture')).preventScreenCaptureAsync() },
      { label: 'allowScreenCaptureAsync()', run: async () => (await import('expo-screen-capture')).allowScreenCaptureAsync() },
    ],
  },
  {
    id: 'expo-mail-composer',
    nativeName: 'ExpoMailComposer',
    summary: 'Opens the system mail composer. The simulator has no Mail account.',
    actions: [
      { label: 'isAvailableAsync()', run: async () => (await import('expo-mail-composer')).isAvailableAsync() },
      { label: 'composeAsync()', run: async () => (await import('expo-mail-composer')).composeAsync({ subject: 'Hello from NitroUI' }), interactive: true },
    ],
  },
  {
    id: 'expo-sms',
    nativeName: 'ExpoSMS',
    summary: 'Opens the system SMS composer. The simulator cannot send SMS.',
    actions: [
      { label: 'isAvailableAsync()', run: async () => (await import('expo-sms')).isAvailableAsync() },
      { label: 'sendSMSAsync()', run: async () => (await import('expo-sms')).sendSMSAsync([], 'Hello from NitroUI'), interactive: true },
    ],
  },
  {
    id: 'expo-sensors',
    nativeName: 'ExponentAccelerometer',
    summary: 'Accelerometer, gyroscope, magnetometer, barometer, device motion and pedometer. The simulator has no sensors.',
    actions: [
      {
        label: 'isAvailableAsync() for each sensor',
        run: async () => {
          const Sensors = await import('expo-sensors')
          const sensors = { Accelerometer: Sensors.Accelerometer, Gyroscope: Sensors.Gyroscope, Magnetometer: Sensors.Magnetometer, Barometer: Sensors.Barometer, DeviceMotion: Sensors.DeviceMotion, Pedometer: Sensors.Pedometer }
          const entries = await Promise.all(Object.entries(sensors).map(async ([name, sensor]) => `${name} ${await sensor.isAvailableAsync()}`))
          return entries.join(', ')
        },
      },
    ],
  },
  {
    id: 'expo-web-browser',
    nativeName: 'ExpoWebBrowser',
    summary: 'Opens web pages in the system browser view, and runs auth sessions.',
    actions: [
      { label: 'openBrowserAsync(expo.dev)', run: async () => (await import('expo-web-browser')).openBrowserAsync('https://expo.dev', { controlsColor: '#ff5a1f' }), interactive: true },
    ],
  },
  {
    id: 'expo-image-picker',
    nativeName: 'ExponentImagePicker',
    summary: 'Picks images and videos from the library, or takes them with the camera.',
    actions: [
      { label: 'getMediaLibraryPermissionsAsync()', run: async () => (await (await import('expo-image-picker')).getMediaLibraryPermissionsAsync()).status },
      { label: 'getCameraPermissionsAsync()', run: async () => (await (await import('expo-image-picker')).getCameraPermissionsAsync()).status },
      { label: 'launchImageLibraryAsync()', run: async () => (await import('expo-image-picker')).launchImageLibraryAsync(), interactive: true },
    ],
  },
  {
    id: 'expo-tracking-transparency',
    nativeName: 'ExpoTrackingTransparency',
    summary: 'Asks for App Tracking Transparency permission.',
    actions: [
      { label: 'isAvailable()', run: async () => (await import('expo-tracking-transparency')).isAvailable() },
      { label: 'getTrackingPermissionsAsync()', run: async () => (await (await import('expo-tracking-transparency')).getTrackingPermissionsAsync()).status },
      { label: 'requestTrackingPermissionsAsync()', run: async () => (await (await import('expo-tracking-transparency')).requestTrackingPermissionsAsync()).status, interactive: true },
    ],
  },
]
