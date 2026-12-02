import { useEffect, useMemo, useState } from 'react'
import * as Haptics from 'expo-haptics'
import { ExpoHost } from 'nitro-expo'
import { TapGestureRecognizer, Text, View } from 'nitro-ui-renderer'
import { Application } from 'nitro-ui-renderer/hybrids'

type ClipboardModule = typeof import('expo-clipboard')

const expoModules = (globalThis as { expo?: { modules?: Record<string, unknown> } }).expo?.modules
const registered = (nativeName: string) => expoModules?.[nativeName] != null

// One call per supported module, run only where its native module is registered (Android only hosts
// Expo Modules v2, see scripts/link.ts). Each line shows the value or the error.
async function checkModules(): Promise<string[]> {
  const checks: [string, string, () => Promise<unknown>][] = [
    ['expo-application', 'ExpoApplication', async () => {
      const Application = await import('expo-application')
      // On iOS, getIosApplicationReleaseTypeAsync goes through the module's Objective-C half (EXProvisioningProfile).
      const releaseType = Application.getIosApplicationReleaseTypeAsync ? await Application.getIosApplicationReleaseTypeAsync().catch(() => 'n/a') : 'n/a'
      return `${Application.applicationId} ${Application.nativeApplicationVersion} (build ${Application.nativeBuildVersion}), iOS release type ${releaseType}`
    }],
    ['expo-device', 'ExpoDevice', async () => {
      const Device = await import('expo-device')
      return `${Device.modelName}, ${Device.osName} ${Device.osVersion}, type ${await Device.getDeviceTypeAsync()}`
    }],
    ['expo-battery', 'ExpoBattery', async () => {
      const Battery = await import('expo-battery')
      return `level ${await Battery.getBatteryLevelAsync()}, state ${await Battery.getBatteryStateAsync()}`
    }],
    ['expo-keep-awake', 'ExpoKeepAwake', async () => {
      const KeepAwake = await import('expo-keep-awake')
      await KeepAwake.activateKeepAwakeAsync('nitro-expo-demo')
      await KeepAwake.deactivateKeepAwake('nitro-expo-demo')
      return `activate + deactivate ok, available ${await KeepAwake.isAvailableAsync()}`
    }],
    ['expo-crypto', 'ExpoCrypto', async () => {
      const Crypto = await import('expo-crypto')
      const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, 'nitro-expo')
      return `sha256 ${digest.slice(0, 16)}…, uuid ${Crypto.randomUUID()}`
    }],
    ['expo-constants', 'ExponentConstants', async () => {
      const { default: Constants } = await import('expo-constants')
      const userAgent = await Constants.getWebViewUserAgentAsync()
      return `${Constants.deviceName}, ${Constants.executionEnvironment}, ${Constants.systemFonts.length} fonts, user agent ${userAgent?.slice(0, 24)}…`
    }],
    ['expo-sharing', 'ExpoSharing', async () => {
      const Sharing = await import('expo-sharing')
      return `available ${await Sharing.isAvailableAsync()}`
    }],
  ]
  const lines: string[] = []
  for (const [name, nativeName, check] of checks) {
    if (!registered(nativeName)) {
      lines.push(`${name}: not available on this platform`)
      continue
    }
    try {
      lines.push(`${name}: ${String(await check())}`)
    } catch (error) {
      lines.push(`${name}: FAILED ${(error as Error).message}`)
    }
  }
  for (const line of lines) console.log(`[nitro-expo demo] ${line}`)
  return lines
}
// expo-clipboard's Android module on npm (58.0.4) still uses the legacy expo-modules-core API, which
// nitro-expo does not host: load it only when its native module is registered.
const hasClipboard = (globalThis as { expo?: { modules?: Record<string, unknown> } }).expo?.modules?.ExpoClipboard != null
const clipboardModule: Promise<ClipboardModule | null> = hasClipboard ? import('expo-clipboard') : Promise.resolve(null)

const moduleNames = new ExpoHost().moduleNames

function Button({ label, onPress }: { label: string; onPress: () => void }) {
  const gestures = useMemo(() => {
    const tap = new TapGestureRecognizer()
    tap.onTap = onPress
    return [tap]
  }, [onPress])
  return (
    <View
      style={{ cornerRadius: 12, background: 'rgba(120, 120, 128, 0.16)' }}
      layout={{ marginTop: 12, paddingVertical: 12, paddingHorizontal: 20 }}
      gestureRecognizers={gestures}
    >
      <Text>{label}</Text>
    </View>
  )
}

export function ExpoDemoScreen() {
  const [status, setStatus] = useState('idle')
  const [moduleChecks, setModuleChecks] = useState<string[]>([])
  const [clipboardEvents, setClipboardEvents] = useState(0)
  const [Clipboard, setClipboard] = useState<ClipboardModule | null>(null)
  useEffect(() => {
    let subscription: { remove(): void } | undefined
    let cancelled = false
    clipboardModule.then((module) => {
      if (cancelled || module == null) return
      setClipboard(module)
      // Event path: native sendEvent -> expo-modules-core EventEmitter (C++) -> JS listener.
      subscription = module.addClipboardListener((event) => {
        console.log(`[nitro-expo demo] onClipboardChanged ${JSON.stringify(event)}`)
        setClipboardEvents((count) => count + 1)
      })
    })
    return () => {
      cancelled = true
      subscription?.remove()
    }
  }, [])
  const run = (label: string, call: () => Promise<unknown>) => () => {
    const started = performance.now()
    console.log(`[nitro-expo demo] calling ${label}`)
    call()
      .then((value) => {
        const ms = (performance.now() - started).toFixed(1)
        console.log(`[nitro-expo demo] ${label} resolved in ${ms} ms -> ${JSON.stringify(value)}`)
        setStatus(`${label}: ${JSON.stringify(value)} (${ms} ms)`)
      })
      .catch((error: Error) => {
        console.error(`[nitro-expo demo] ${label} failed`, error)
        setStatus(`${label}: ${error.message}`)
      })
  }
  return (
    <View layout={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 }}>
      <Text fontSize={22}>Expo modules on NitroUI</Text>
      <Text color={0x666666ff} layout={{ marginTop: 8 }}>{`Registered: ${moduleNames.join(', ') || 'none'}`}</Text>
      <Button label="impactAsync(Heavy)" onPress={run('impactAsync', () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy))} />
      <Button label="notificationAsync(Success)" onPress={run('notificationAsync', () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success))} />
      <Button label="selectionAsync()" onPress={run('selectionAsync', () => Haptics.selectionAsync())} />
      {Clipboard ? (
        <>
          <Button label="Clipboard.setStringAsync" onPress={run('setStringAsync', () => Clipboard.setStringAsync(`hello from NitroUI ${Date.now()}`))} />
          <Button label="Clipboard.getStringAsync" onPress={run('getStringAsync', () => Clipboard.getStringAsync())} />
          <Button label="Clipboard.hasStringAsync" onPress={run('hasStringAsync', () => Clipboard.hasStringAsync())} />
        </>
      ) : (
        <Text color={0x666666ff} layout={{ marginTop: 16 }}>expo-clipboard: not available on this platform</Text>
      )}
      <Button label="Check modules" onPress={() => { checkModules().then(setModuleChecks) }} />
      {registered('ExpoSharing') ? (
        <Button label="Sharing.shareAsync(link)" onPress={run('shareAsync', async () => (await import('expo-sharing')).shareAsync('https://expo.dev'))} />
      ) : null}
      {moduleChecks.map((line) => (
        <Text key={line} fontSize={12} color={0x666666ff} layout={{ marginTop: 4 }}>{line}</Text>
      ))}
      {/* Same call as the dev server's `r` key: recreates the JS runtime, to test that Expo re-attaches. */}
      <Button label="Reload JS runtime" onPress={() => Application.reloadRuntime()} />
      <Text color={0x666666ff} layout={{ marginTop: 16 }}>{status}</Text>
      {Clipboard ? <Text color={0x666666ff} layout={{ marginTop: 8 }}>{`onClipboardChanged events: ${clipboardEvents}`}</Text> : null}
    </View>
  )
}
