// Aggregates bench/results/bench-<platform>-<label>-run<i>.txt into one Markdown table per platform.
// Each cell is the median over runs of each run's median, with the spread of run medians.
// Usage: bun bench/scripts/summarize.ts [platform ...]   (default: ios android)
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const logs = resolve(import.meta.dir, '../results')
const platforms = process.argv.length > 2 ? process.argv.slice(2) : ['ios', 'android']
const ops = ['firstAccess', 'noop', 'add', 'noopAsync', 'noopAsyncHop'] as const
const line = /^\[bench\] (\S+)\s+(\S+)\s+median\s+(\d+) ns/
const install = /installed in ([\d.]+) ms|attached to NitroUI's runtime in ([\d.]+) ms/

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

const format = (ns: number) => (ns >= 10_000 ? `${(ns / 1000).toFixed(1)} µs` : `${Math.round(ns)} ns`)

for (const platform of platforms) {
  const files = readdirSync(logs).filter((f) => f.startsWith(`bench-${platform}-`) && f.endsWith('.txt'))
  if (files.length === 0) continue
  // app label -> "target op" -> run medians
  const samples = new Map<string, Map<string, number[]>>()
  const installs = new Map<string, number[]>()
  for (const file of files) {
    const app = file.replace(`bench-${platform}-`, '').replace(/-run\d+\.txt$/, '')
    const perApp = samples.get(app) ?? new Map<string, number[]>()
    samples.set(app, perApp)
    for (const text of readFileSync(join(logs, file), 'utf8').split('\n')) {
      const installMatch = text.match(install)
      if (installMatch) installs.set(app, [...(installs.get(app) ?? []), Number(installMatch[1] ?? installMatch[2])])
      const match = text.match(line)
      if (!match) continue
      const key = `${match[1]} ${match[2]}`
      perApp.set(key, [...(perApp.get(key) ?? []), Number(match[3])])
    }
  }
  console.log(`\n### ${platform}\n`)
  console.log(`| app / target | ${ops.join(' | ')} |`)
  console.log(`|---|${ops.map(() => '---').join('|')}|`)
  for (const [app, perApp] of [...samples].sort()) {
    const targets = [...new Set([...perApp.keys()].map((k) => k.split(' ')[0]!))]
    for (const target of targets) {
      const cells = ops.map((op) => {
        const values = perApp.get(`${target} ${op}`)
        if (!values) return '—'
        const spread = values.length > 1 ? ` (${format(Math.min(...values))}–${format(Math.max(...values))})` : ''
        return `${format(median(values))}${spread}`
      })
      console.log(`| ${app} / ${target} | ${cells.join(' | ')} |`)
    }
  }
  for (const [app, values] of installs) {
    console.log(`\nExpo runtime install (${app}, native timer, ${values.length} launches): median ${median(values).toFixed(1)} ms, min ${Math.min(...values).toFixed(1)}, max ${Math.max(...values).toFixed(1)}`)
  }
}
