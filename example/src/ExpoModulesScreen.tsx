import { useEffect, useMemo, useState, type ComponentProps, type ReactNode } from 'react'
import { Performance, Platform } from 'nitro-ui-core'
import { createStackNavigator, useNavigation, useRoute } from 'nitro-ui-navigation'
import { ScrollView, ScrollViewContent, TapGestureRecognizer, Text, View, useColorScheme } from 'nitro-ui-renderer'
import { Application } from 'nitro-ui-renderer/hybrids'
import { actionsFor, demos, isAvailable, registeredNativeModules, type ExpoModuleDemo, type ModuleAction } from './expoModules'

const Stack = createStackNavigator()
const clock = new Performance()
const platformName = Platform.OS === 'ios' ? 'iOS' : 'Android'

/** The Expo tab: the list of modules, and one screen per module. */
export function ExpoModulesTab() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="Expo modules" component={ModuleListScreen} />
      <Stack.Screen
        name="Module"
        component={ModuleScreen}
        options={({ route }) => ({ title: (route.params as { id: string }).id })}
      />
    </Stack.Navigator>
  )
}

function usePalette() {
  const dark = useColorScheme() === 'dark'
  return {
    text: dark ? '#ffffff' : '#000000',
    secondary: dark ? '#98989f' : '#6c6c70',
    card: dark ? 'rgba(120, 120, 128, 0.24)' : 'rgba(120, 120, 128, 0.12)',
    available: '#34c759',
    unavailable: '#8e8e93',
    error: '#ff3b30',
    tint: dark ? '#0a84ff' : '#007aff',
  }
}

function Tappable({ onPress, children, layout, style }: {
  onPress: () => void
  children: ReactNode
  layout?: ComponentProps<typeof View>['layout']
  style?: ComponentProps<typeof View>['style']
}) {
  const gestures = useMemo(() => {
    const tap = new TapGestureRecognizer()
    tap.onTap = onPress
    return [tap]
  }, [onPress])
  return <View gestureRecognizers={gestures} layout={layout} style={style}>{children}</View>
}

function Screen({ children }: { children: ReactNode }) {
  return (
    <ScrollView>
      <ScrollViewContent>
        <View layout={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 32 }}>{children}</View>
      </ScrollViewContent>
    </ScrollView>
  )
}

function SectionTitle({ children }: { children: string }) {
  const palette = usePalette()
  return <Text fontSize={13} fontWeight="semibold" color={palette.secondary} layout={{ marginTop: 24, marginBottom: 8, marginLeft: 4 }}>{children}</Text>
}

function StatusBadge({ available }: { available: boolean }) {
  const palette = usePalette()
  return (
    <Text fontSize={12} fontWeight="medium" color={available ? palette.available : palette.unavailable}>
      {available ? 'Available' : `Not on ${platformName}`}
    </Text>
  )
}

function ModuleListScreen() {
  const palette = usePalette()
  const navigation = useNavigation<any>()
  const available = demos.filter(isAvailable)
  const unavailable = demos.filter((demo) => !isAvailable(demo))
  const row = (demo: ExpoModuleDemo) => (
    <Tappable
      key={demo.id}
      onPress={() => navigation.navigate('Module', { id: demo.id })}
      style={{ cornerRadius: 14, background: palette.card }}
      layout={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16, marginBottom: 8 }}
    >
      <View layout={{ flex: 1 }}>
        <View layout={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text fontSize={17} fontWeight="semibold" color={palette.text}>{demo.id}</Text>
          <StatusBadge available={isAvailable(demo)} />
        </View>
        <Text fontSize={14} color={palette.secondary} numberOfLines={2} layout={{ marginTop: 4 }}>{demo.summary}</Text>
      </View>
      <Text fontSize={22} color={palette.secondary} layout={{ marginLeft: 12 }}>›</Text>
    </Tappable>
  )
  return (
    <Screen>
      <Text fontSize={15} color={palette.secondary}>
        Expo modules running unchanged in a NitroUI app. Open one to call its API.
      </Text>
      <SectionTitle>{`ON ${platformName.toUpperCase()}`}</SectionTitle>
      {available.map(row)}
      {unavailable.length > 0 ? <SectionTitle>{`NOT ON ${platformName.toUpperCase()}`}</SectionTitle> : null}
      {unavailable.map(row)}
      <SectionTitle>RUNTIME</SectionTitle>
      <View style={{ cornerRadius: 14, background: palette.card }} layout={{ paddingVertical: 12, paddingHorizontal: 16 }}>
        <Text fontSize={14} color={palette.secondary}>{`Native modules: ${registeredNativeModules().join(', ') || 'none'}`}</Text>
        <CheckAll />
        {/* Same call as the dev server's `r` key: recreates the JS runtime, to test that Expo re-attaches. */}
        <Tappable onPress={() => Application.reloadRuntime()} layout={{ marginTop: 12 }}>
          <Text fontSize={17} color={palette.tint}>Reload JS runtime</Text>
        </Tappable>
      </View>
    </Screen>
  )
}

// Runs every action that opens no system UI, for every module available on this platform, one after the
// other, and logs each result: a quick check after an Expo or NitroUI upgrade.
async function runAllChecks(): Promise<{ passed: number; failures: string[] }> {
  let passed = 0
  const failures: string[] = []
  for (const demo of demos.filter(isAvailable)) {
    for (const action of actionsFor(demo).filter((candidate) => !candidate.interactive)) {
      try {
        const value = await action.run()
        console.log(`[nitro-expo check] ${demo.id} ${action.label} -> ${JSON.stringify(value)}`)
        passed += 1
      } catch (error) {
        console.error(`[nitro-expo check] ${demo.id} ${action.label} FAILED`, error)
        failures.push(`${demo.id} ${action.label}: ${(error as Error).message}`)
      }
    }
  }
  return { passed, failures }
}

function CheckAll() {
  const palette = usePalette()
  const [summary, setSummary] = useState<{ text: string; failures: string[] } | null>(null)
  const run = () => {
    setSummary({ text: 'running…', failures: [] })
    runAllChecks().then(({ passed, failures }) => setSummary({ text: `${passed} passed, ${failures.length} failed`, failures }))
  }
  return (
    <View layout={{ marginTop: 12 }}>
      <Tappable onPress={run}>
        <Text fontSize={17} color={palette.tint}>Run all checks</Text>
      </Tappable>
      {summary ? <Text fontSize={14} color={summary.failures.length ? palette.error : palette.available} layout={{ marginTop: 4 }}>{summary.text}</Text> : null}
      {summary?.failures.map((failure) => (
        <Text key={failure} fontSize={13} color={palette.error} numberOfLines={3} layout={{ marginTop: 4 }}>{failure}</Text>
      ))}
    </View>
  )
}

type Result = { value: string; failed: boolean }

function ActionRow({ action }: { action: ModuleAction }) {
  const palette = usePalette()
  const [result, setResult] = useState<Result | null>(null)
  const run = () => {
    const started = clock.now()
    setResult({ value: 'running…', failed: false })
    action.run()
      .then((value) => {
        const ms = (clock.now() - started).toFixed(1)
        console.log(`[nitro-expo demo] ${action.label} -> ${JSON.stringify(value)} (${ms} ms)`)
        setResult({ value: `${value === undefined ? 'done' : JSON.stringify(value)} · ${ms} ms`, failed: false })
      })
      .catch((error: Error) => {
        console.error(`[nitro-expo demo] ${action.label} failed`, error)
        setResult({ value: error.message, failed: true })
      })
  }
  return (
    <Tappable onPress={run} style={{ cornerRadius: 14, background: palette.card }} layout={{ paddingVertical: 12, paddingHorizontal: 16, marginBottom: 8 }}>
      <Text fontSize={17} color={palette.tint}>{action.label}</Text>
      {result ? (
        <Text fontSize={13} color={result.failed ? palette.error : palette.secondary} numberOfLines={3} layout={{ marginTop: 6 }}>
          {result.value}
        </Text>
      ) : null}
    </Tappable>
  )
}

// expo-clipboard reports changes through an Expo event: native sendEvent -> EventEmitter -> JS listener.
function ClipboardEvents() {
  const palette = usePalette()
  const [count, setCount] = useState(0)
  useEffect(() => {
    let subscription: { remove(): void } | undefined
    let cancelled = false
    import('expo-clipboard').then((Clipboard) => {
      if (cancelled) return
      subscription = Clipboard.addClipboardListener(() => setCount((value) => value + 1))
    })
    return () => {
      cancelled = true
      subscription?.remove()
    }
  }, [])
  return <Text fontSize={14} color={palette.secondary} layout={{ marginTop: 8, marginLeft: 4 }}>{`onClipboardChanged events: ${count}`}</Text>
}

function ModuleScreen() {
  const palette = usePalette()
  const { id } = useRoute().params as { id: string }
  const demo = demos.find((candidate) => candidate.id === id)!
  const available = isAvailable(demo)
  return (
    <Screen>
      <View style={{ cornerRadius: 14, background: palette.card }} layout={{ paddingVertical: 12, paddingHorizontal: 16 }}>
        <StatusBadge available={available} />
        <Text fontSize={15} color={palette.text} layout={{ marginTop: 6 }}>{demo.summary}</Text>
        <Text fontSize={13} color={palette.secondary} layout={{ marginTop: 6 }}>{`Native module: ${demo.nativeName}`}</Text>
      </View>
      {available ? (
        <>
          <SectionTitle>ACTIONS</SectionTitle>
          {actionsFor(demo).map((action) => <ActionRow key={action.label} action={action} />)}
          {demo.id === 'expo-clipboard' ? <ClipboardEvents /> : null}
        </>
      ) : (
        <Text fontSize={15} color={palette.secondary} layout={{ marginTop: 16, marginLeft: 4 }}>
          {`nitro-expo does not build this module for ${platformName}: see the compatibility table in the README.`}
        </Text>
      )}
    </Screen>
  )
}
