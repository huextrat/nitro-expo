// Moves the example app and nitro-expo to the latest npm releases of the same Expo SDK major
// (e.g. every expo-* package and expo-modules-core at their newest 58.x). Used by the weekly
// "Expo drift" workflow to find out before users do when an Expo patch release breaks the layer.
// Usage: bun scripts/use-latest-expo.ts   (then `bun install` in example/ and build)
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dir, '..')
const compatibility = JSON.parse(readFileSync(join(root, 'packages/nitro-expo/compatibility.json'), 'utf8'))
const sdk: number = compatibility.expoSdk

function latest(name: string): string {
  const result = Bun.spawnSync(['npm', 'view', `${name}@>=${sdk} <${sdk + 1}`, 'version', '--json'])
  if (result.exitCode !== 0) throw new Error(`npm view ${name} failed: ${result.stderr.toString()}`)
  const versions = JSON.parse(result.stdout.toString()) as string | string[]
  const list = (Array.isArray(versions) ? versions : [versions]).filter((v) => !v.includes('-'))
  if (list.length === 0) throw new Error(`no ${name} release for SDK ${sdk}`)
  return list[list.length - 1]!
}

function update(path: string, edit: (manifest: Record<string, any>) => string[]) {
  const manifest = JSON.parse(readFileSync(path, 'utf8'))
  const changes = edit(manifest)
  writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`)
  for (const change of changes) console.log(`${path.replace(`${root}/`, '')}: ${change}`)
}

update(join(root, 'packages/nitro-expo/package.json'), (manifest) => {
  const version = latest('expo-modules-core')
  manifest.dependencies['expo-modules-core-native'] = `npm:expo-modules-core@${version}`
  return [`expo-modules-core ${version}`]
})

update(join(root, 'example/package.json'), (manifest) => {
  const changes: string[] = []
  for (const name of Object.keys(manifest.dependencies)) {
    // The stand-ins answer to `expo` and `expo-modules-core`; only real Expo module packages move.
    if (!name.startsWith('expo-') || name === 'expo-modules-core' || name === 'expo-bench') continue
    const version = latest(name)
    manifest.dependencies[name] = version
    changes.push(`${name} ${version}`)
  }
  return changes
})
