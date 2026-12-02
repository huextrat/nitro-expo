// Size of Release builds, counting only arm64 so apps built for different architectures compare.
//   iOS: every file of the .app, Mach-O files counted by their arm64 slice (uncompressed, simulator build).
//   Android: every APK entry except native libraries of other ABIs (uncompressed and compressed).
// Usage: bun bench/scripts/sizes.ts ios <label>=<path.app> ...   |   bun bench/scripts/sizes.ts android <label>=<path.apk> ...
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const [platform, ...apps] = process.argv.slice(2)
const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`

function arm64Size(file: string): number {
  if (statSync(file).size < 8) return statSync(file).size
  const header = readFileSync(file).subarray(0, 8)
  const magic = header.readUInt32BE(0)
  if (magic !== 0xcafebabe) return statSync(file).size // thin Mach-O or not Mach-O
  const info = Bun.spawnSync(['lipo', '-detailed_info', file]).stdout.toString()
  const arm64 = info.split('architecture ').find((block) => block.startsWith('arm64\n'))
  const size = arm64?.match(/size (\d+)/)
  return size ? Number(size[1]) : statSync(file).size
}

function walk(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    if (entry.isSymbolicLink()) return []
    return entry.isDirectory() ? walk(path) : [path]
  })
}

for (const argument of apps) {
  const [label, path] = argument.split('=') as [string, string]
  if (platform === 'ios') {
    const files = walk(path)
    const total = files.reduce((sum, file) => sum + arm64Size(file), 0)
    const frameworks = files.filter((f) => f.includes('.framework/')).reduce((sum, file) => sum + arm64Size(file), 0)
    console.log(`${label}: ${mb(total)} arm64 (frameworks ${mb(frameworks)})`)
  } else {
    const listing = Bun.spawnSync(['unzip', '-lv', path]).stdout.toString().split('\n')
    let uncompressed = 0
    let compressed = 0
    let native = 0
    let dex = 0
    for (const row of listing) {
      const columns = row.trim().split(/\s+/)
      if (columns.length < 8 || !/^\d+$/.test(columns[0]!)) continue
      const name = columns[columns.length - 1]!
      if (name.startsWith('lib/') && !name.startsWith('lib/arm64-v8a/')) continue
      uncompressed += Number(columns[0])
      compressed += Number(columns[2])
      if (name.startsWith('lib/arm64-v8a/')) native += Number(columns[0])
      if (name.endsWith('.dex')) dex += Number(columns[0])
    }
    console.log(`${label}: ${mb(uncompressed)} arm64 uncompressed, ${mb(compressed)} compressed (native ${mb(native)}, dex ${mb(dex)})`)
  }
}
