import { useEffect, useState } from 'react'
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import { type BenchRow, type BenchTarget, jsBaseline, optionsFor, runBenchmarks } from 'bench-harness'
import { getExpoBench, getExpoBenchClassic } from 'expo-bench'
import * as Haptics from 'expo-haptics'

// Same runner and Expo targets as the NitroUI app (example/src/BenchScreen.tsx), here on
// React Native with Expo's own module runtime: the reference the nitro-expo layer is compared with.
const targets: BenchTarget[] = [
  jsBaseline,
  { name: 'expo-macros', create: () => getExpoBench() },
  { name: 'expo-classic', create: () => getExpoBenchClassic() },
]

export default function App() {
  const [rows, setRows] = useState<BenchRow[]>([])
  const [status, setStatus] = useState('waiting')
  useEffect(() => {
    // R8 check: expo-haptics' enum arguments must survive minification in a release build.
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)
      .then(() => console.log('[bench] haptics impactAsync(Heavy) ok'))
      .catch((error: Error) => console.log(`[bench] haptics impactAsync(Heavy) failed: ${error.message}`))
    const timer = setTimeout(() => {
      setStatus('running')
      console.log(`[bench] app=expo-rn platform=${Platform.OS}`)
      runBenchmarks(targets, (line) => console.log(line), optionsFor(Platform.OS))
        .then((result) => {
          setRows(result)
          setStatus('done')
          console.log(`[bench] json ${JSON.stringify({ app: 'expo-rn', platform: Platform.OS, rows: result })}`)
        })
        .catch((error: Error) => {
          setStatus(`failed: ${error.message}`)
          console.error('[bench] failed', error)
        })
    }, 2000)
    return () => clearTimeout(timer)
  }, [])
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Call overhead</Text>
      <Text>{`status: ${status}`}</Text>
      {rows.map((row) => (
        <Text key={`${row.target}-${row.op}`} style={styles.row}>{`${row.target} ${row.op}: ${row.medianNs} ns`}</Text>
      ))}
      <View style={styles.spacer} />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: 16, paddingTop: 64 },
  title: { fontSize: 22 },
  row: { fontSize: 13, marginTop: 4 },
  spacer: { height: 120 },
})
