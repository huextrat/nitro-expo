// Regenerates the compatibility table of the repository README from compatibility.json.
// Usage: bun packages/nitro-expo/scripts/compat-table.ts [--check]
//   --check: exit 1 if the README is out of date (for CI), without writing it.
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

type Status = 'supported' | 'untested' | 'unsupported'
type Entry = { version?: string; ios: Status; android: Status; checked?: string; notes?: Partial<Record<'ios' | 'android', string>> }

const moduleRoot = resolve(import.meta.dir, '..')
const readmePath = resolve(moduleRoot, '../../README.md')
const compatibility = JSON.parse(readFileSync(join(moduleRoot, 'compatibility.json'), 'utf8')) as {
  expoSdk: number
  expoModulesCore: string
  modules: Record<string, Entry>
}

const label: Record<Status, string> = { supported: '✅', untested: '🟡', unsupported: '❌' }
const order: Record<Status, number> = { supported: 0, untested: 1, unsupported: 2 }
const rank = (entry: Entry) => Math.min(order[entry.ios], order[entry.android]) * 3 + Math.max(order[entry.ios], order[entry.android])

const rows = Object.entries(compatibility.modules)
  .sort(([a, x], [b, y]) => rank(x) - rank(y) || a.localeCompare(b))
  .map(([name, entry]) => {
    const notes = [entry.notes?.ios && `**iOS:** ${entry.notes.ios}`, entry.notes?.android && `**Android:** ${entry.notes.android}`]
      .filter(Boolean)
      .join('<br>')
    const version = entry.version ?? '—'
    const docs = name === 'expo-store-review' ? 'storereview' : name.replace(/^expo-/, '')
    return `| [${name}](https://docs.expo.dev/versions/latest/sdk/${docs}/) | ${version} | ${label[entry.ios]} | ${label[entry.android]} | ${notes} |`
  })

const table = [
  '| Module | Tested version | iOS | Android | Notes |',
  '|---|---|:---:|:---:|---|',
  ...rows,
  '',
  `✅ supported and verified · 🟡 not tested yet · ❌ not supported. Expo SDK ${compatibility.expoSdk}`,
  `(expo-modules-core ${compatibility.expoModulesCore}). Generated from`,
  '[`compatibility.json`](packages/nitro-expo/compatibility.json), which also decides what `nitro-expo link` builds.',
].join('\n')

const start = '<!-- compatibility-table:start -->'
const end = '<!-- compatibility-table:end -->'
const readme = readFileSync(readmePath, 'utf8')
const from = readme.indexOf(start)
const to = readme.indexOf(end)
if (from === -1 || to === -1) throw new Error(`README.md must contain ${start} and ${end}`)
const updated = `${readme.slice(0, from + start.length)}\n${table}\n${readme.slice(to)}`

if (process.argv.includes('--check')) {
  if (updated !== readme) {
    console.error('README.md compatibility table is out of date: run bun packages/nitro-expo/scripts/compat-table.ts')
    process.exit(1)
  }
} else {
  writeFileSync(readmePath, updated)
  console.log(`README.md: ${rows.length} modules`)
}
