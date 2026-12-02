import { useEffect, useState } from 'react'
import { Bench } from 'app-bench'
import { type BenchRow, type BenchTarget, jsBaseline, optionsFor, runBenchmarks } from 'bench-harness'
import { getExpoBench, getExpoBenchClassic } from 'expo-bench'
import { Performance, Platform } from 'nitro-ui-core'
import { ScrollView, Text, View } from 'nitro-ui-renderer'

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

export function BenchScreen() {
  const [, setVersion] = useState(0)
  useEffect(() => {
    const listener = () => setVersion((v) => v + 1)
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }, [])
  return (
    <ScrollView layout={{ flex: 1 }}>
      <View layout={{ paddingHorizontal: 16, paddingTop: 64, paddingBottom: 120 }}>
        <Text fontSize={22}>Call overhead</Text>
        <Text color={0x666666ff} layout={{ marginTop: 4 }}>{`status: ${status}`}</Text>
        {rows.map((row) => (
          <Text key={`${row.target}-${row.op}`} fontSize={13} layout={{ marginTop: 4 }}>
            {`${row.target} ${row.op}: ${row.medianNs} ns`}
          </Text>
        ))}
      </View>
    </ScrollView>
  )
}
