import { useEffect, useState } from 'react'
import { Bench } from 'app-bench'
import { type BenchRow, type BenchTarget, jsBaseline, optionsFor, runBenchmarks } from 'bench-harness'
import { getExpoBench, getExpoBenchClassic } from 'expo-bench'
import { Performance, Platform } from 'nitro-ui-core'
import { ScrollView, ScrollViewContent, Text, View, useColorScheme, useSafeAreaInsets } from 'nitro-ui-renderer'

// Same targets and runner as bench/expo-rn-app, plus the Nitro HybridObject only NitroUI has.
const targets: BenchTarget[] = [
  jsBaseline,
  { name: 'nitro', create: () => new Bench() },
  { name: 'expo-macros', create: () => getExpoBench() },
  { name: 'expo-classic', create: () => getExpoBenchClassic() },
]

// NitroUI's monotonic clock: Release builds define no global `performance`.
const clock = new Performance()

let rows: BenchRow[] = []
let status = 'waiting'
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())

// Runs once per launch, shortly after startup, whichever tab is shown.
setTimeout(() => {
  status = 'running'
  notify()
  // The cost of installing Expo's runtime is logged natively by nitro-expo's host ("installed in … ms").
  console.log(`[bench] app=nitroui platform=${Platform.OS}`)
  runBenchmarks(targets, (line) => console.log(line), { ...optionsFor(Platform.OS), now: () => clock.now() })
    .then((result) => {
      rows = result
      status = 'done'
      console.log(`[bench] json ${JSON.stringify({ app: 'nitroui', platform: Platform.OS, rows })}`)
      notify()
    })
    .catch((error: Error) => {
      status = `failed: ${error.message}`
      console.error('[bench] failed', error)
      notify()
    })
}, 2000)

const format = (ns: number) =>
  ns >= 1_000_000 ? `${(ns / 1_000_000).toFixed(1)} ms` : ns >= 1_000 ? `${(ns / 1_000).toFixed(1)} µs` : `${ns} ns`

export function BenchScreen() {
  const [, setVersion] = useState(0)
  const insets = useSafeAreaInsets()
  const dark = useColorScheme() === 'dark'
  const text = dark ? '#ffffff' : '#000000'
  const secondary = dark ? '#98989f' : '#6c6c70'
  const card = dark ? 'rgba(120, 120, 128, 0.24)' : 'rgba(120, 120, 128, 0.12)'
  const byTarget = new Map<string, BenchRow[]>()
  for (const row of rows) byTarget.set(row.target, [...(byTarget.get(row.target) ?? []), row])
  useEffect(() => {
    const listener = () => setVersion((v) => v + 1)
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }, [])
  return (
    // A ScrollView takes a single ScrollViewContent child.
    <ScrollView contentInsetAdjustmentBehavior="never">
      <ScrollViewContent>
        <View layout={{ paddingHorizontal: 16, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 96 }}>
          <Text fontSize={28} fontWeight="bold" color={text}>Call overhead</Text>
          <Text color={secondary} layout={{ marginTop: 4 }}>
            {`Median cost per call of the same empty native call, through each path. Only Release builds give meaningful numbers. Status: ${status}.`}
          </Text>
          {[...byTarget].map(([target, targetRows]) => (
            <View key={target} layout={{ marginTop: 20 }}>
              <Text fontSize={13} fontWeight="semibold" color={secondary} layout={{ marginBottom: 8, marginLeft: 4 }}>{target.toUpperCase()}</Text>
              <View style={{ cornerRadius: 14, background: card }} layout={{ paddingVertical: 6, paddingHorizontal: 16 }}>
                {targetRows.map((row) => (
                  <View key={row.op} layout={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
                    <Text fontSize={15} color={text}>{row.op}</Text>
                    <Text fontSize={15} fontWeight="medium" color={text}>{format(row.medianNs)}</Text>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </View>
      </ScrollViewContent>
    </ScrollView>
  )
}
