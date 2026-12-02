#!/usr/bin/env bun
// nitro-expo command line.
//   nitro-expo setup   Configure a NitroUI app once. Safe to run again: it only adds what is missing.
//   nitro-expo link    Prepare the native build from the installed Expo modules. Runs before
//                      `nitro-ui prepare` (setup adds it to the app's postinstall).
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const packageRoot = resolve(import.meta.dir, '..')
const version: string = readJson(join(packageRoot, 'package.json')).version

// The app names the JS stand-ins take: Expo module packages import `expo`, `expo-modules-core` and
// `react-native`; in a NitroUI app those names resolve to small packages backed by NitroUI.
const shims = {
  expo: { name: '@nitro-expo/expo', directory: 'expo-shim' },
  'expo-modules-core': { name: '@nitro-expo/expo-modules-core', directory: 'expo-modules-core-shim' },
  'react-native': { name: '@nitro-expo/react-native', directory: 'react-native-shim' },
} as const

const [command, ...rest] = process.argv.slice(2)
const appRoot = process.cwd()

switch (command) {
  case 'setup':
    setup(option('--source'))
    break
  case 'link':
    link()
    break
  default:
    console.log(`nitro-expo ${version}

Usage (from the root of a NitroUI app):
  nitro-expo setup     Configure the app once, then run \`bun install\`.
  nitro-expo link      Prepare the native build (runs automatically on \`bun install\`).

Options for setup:
  --source <dir>       Use local packages instead of npm: a directory of packed tarballs
                       (bun pm pack) or the repository's packages/ directory.`)
    process.exit(command === undefined || command === 'help' || command === '--help' ? 0 : 1)
}

function option(name: string): string | undefined {
  const index = rest.indexOf(name)
  return index === -1 ? undefined : rest[index + 1]
}

function readJson(path: string) {
  return JSON.parse(readFileSync(path, 'utf8'))
}

function writeJson(path: string, value: unknown) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`)
}

function fail(message: string): never {
  console.error(`nitro-expo: ${message}`)
  process.exit(1)
}

function link() {
  const script = join(packageRoot, 'scripts/link.ts')
  const result = Bun.spawnSync([process.execPath, script, appRoot], { stdio: ['inherit', 'inherit', 'inherit'] })
  process.exit(result.exitCode ?? 1)
}

/** The dependency spec for a package: npm by default, or a local tarball or directory. */
function spec(packageName: string, directory: string, source: string | undefined): string {
  if (source === undefined) return packageName === 'nitro-expo' ? `^${version}` : `npm:${packageName}@^${version}`
  const sourceDir = resolve(source)
  const tarballPrefix = `${packageName.replace('@', '').replace('/', '-')}-`
  // `<prefix><version>.tgz`: the version must follow the prefix, so nitro-expo does not match nitro-expo-expo.
  const tarball = readdirSync(sourceDir).find((file) => file.startsWith(tarballPrefix) && /^\d/.test(file.slice(tarballPrefix.length)) && file.endsWith('.tgz'))
  if (tarball !== undefined) return `file:${relative(appRoot, join(sourceDir, tarball))}`
  if (existsSync(join(sourceDir, directory, 'package.json'))) return `file:${relative(appRoot, join(sourceDir, directory))}`
  fail(`no ${packageName} in ${source} (expected ${tarballPrefix}<version>.tgz or ${directory}/)`)
}

function setup(source: string | undefined) {
  const manifestPath = join(appRoot, 'package.json')
  if (!existsSync(manifestPath)) fail('run this from the root of your NitroUI app (no package.json here).')
  const manifest = readJson(manifestPath)
  const dependencies: Record<string, string> = (manifest.dependencies ??= {})
  if (dependencies['nitro-ui-cli'] === undefined) fail('this does not look like a NitroUI app (no nitro-ui-cli dependency).')
  const changes: string[] = []

  // 1. nitro-expo and the JS stand-ins. An existing entry is left alone, unless it is the real
  //    React Native or Expo, which cannot run in a NitroUI app.
  if (dependencies['nitro-expo'] === undefined) {
    dependencies['nitro-expo'] = spec('nitro-expo', 'nitro-expo', source)
    changes.push(`added nitro-expo (${dependencies['nitro-expo']})`)
  }
  for (const [name, shim] of Object.entries(shims)) {
    const current = dependencies[name]
    if (current !== undefined) {
      const isShim = current.includes(shim.name) || current.includes(shim.directory)
      if (!isShim) fail(`"${name}": "${current}" is in your dependencies. NitroUI apps cannot use the real ${name}; remove it and run setup again.`)
      continue
    }
    dependencies[name] = spec(shim.name, shim.directory, source)
    changes.push(`added ${name} → ${dependencies[name]}`)
  }

  // 2. Run `nitro-expo link` before every `nitro-ui prepare` that `bun install` triggers.
  const scripts: Record<string, string> = (manifest.scripts ??= {})
  const postinstall = scripts.postinstall ?? 'nitro-ui prepare'
  if (!postinstall.includes('nitro-expo link')) {
    scripts.postinstall = `nitro-expo link && ${postinstall}`
    changes.push(`postinstall: ${scripts.postinstall}`)
  }

  // 3. Patches to NitroUI packages, for its current version:
  //    - nitro-ui-cli writes iOS 16.0 into the app package; Expo's Swift code needs iOS 16.4.
  //    - nitro-ui-bundler does not resolve platform files (Module.ios.js, Module.native.js), where Expo
  //      packages keep their native bindings.
  // The version the app declares wins over the installed one: after a NitroUI upgrade, setup runs before
  // `bun install` installs it.
  const installedCli = installedManifest('nitro-ui-cli')
  const cliVersion = (dependencies['nitro-ui-cli'] ?? manifest.devDependencies?.['nitro-ui-cli'])?.replace(/^[\^~]/, '') ?? installedCli?.version
  if (cliVersion === undefined) fail('nitro-ui-cli is not in your dependencies: is this a NitroUI app?')
  // nitro-ui-cli pins nitro-ui-bundler, in lockstep with its own version.
  const bundlerVersion = (installedCli?.version === cliVersion ? installedCli?.dependencies?.['nitro-ui-bundler'] : undefined) ?? cliVersion
  const nitroPatches = [
    { name: 'nitro-ui-cli', version: cliVersion, why: 'app package targets iOS 16.4' },
    { name: 'nitro-ui-bundler', version: bundlerVersion, why: 'bundler resolves .ios.js / .android.js / .native.js files' },
  ]
  const patched: Record<string, string> = (manifest.patchedDependencies ??= {})
  for (const { name, version, why } of nitroPatches) {
    // A patch for another version of the package is left over from before a NitroUI upgrade.
    for (const key of Object.keys(patched).filter((key) => key.startsWith(`${name}@`) && key !== `${name}@${version}`)) {
      rmSync(join(appRoot, patched[key]!), { force: true })
      changes.push(`removed ${patched[key]} (${name} is now ${version})`)
      delete patched[key]
    }
    const patch = `${name}@${version}.patch`
    if (!existsSync(join(packageRoot, 'patches', patch))) {
      console.warn(`nitro-expo: no patch for ${name} ${version} (${why}). See the README.`)
      continue
    }
    if (patched[`${name}@${version}`] !== undefined) continue
    mkdirSync(join(appRoot, 'patches'), { recursive: true })
    copyFileSync(join(packageRoot, 'patches', patch), join(appRoot, 'patches', patch))
    patched[`${name}@${version}`] = `patches/${patch}`
    changes.push(`patches/${patch} (${why})`)
  }
  writeJson(manifestPath, manifest)
  changes.push(...raiseIOSDeploymentTarget())

  // 4. Never install React Native: Expo packages list it as a peer dependency.
  const bunfig = join(appRoot, 'bunfig.toml')
  const bunfigText = existsSync(bunfig) ? readFileSync(bunfig, 'utf8') : ''
  if (!/^\s*peer\s*=\s*false/m.test(bunfigText)) {
    const comment = '# nitro-expo: Expo packages declare react-native as a peer; NitroUI apps must never install it.'
    const updated = /^\[install\]/m.test(bunfigText)
      ? bunfigText.replace(/^\[install\]\s*$/m, `[install]\n${comment}\npeer = false`)
      : `${bunfigText}${bunfigText && !bunfigText.endsWith('\n') ? '\n' : ''}[install]\n${comment}\npeer = false\n`
    writeFileSync(bunfig, updated)
    changes.push('bunfig.toml: [install] peer = false')
  }

  // 5. Install Expo's runtime before any Expo module loads.
  const entry = ['src/index.tsx', 'src/index.ts', 'index.tsx', 'index.ts'].map((f) => join(appRoot, f)).find(existsSync)
  if (entry === undefined) {
    console.warn("nitro-expo: entry file not found. Add `import 'nitro-expo/install'` as its first line.")
  } else if (!readFileSync(entry, 'utf8').includes("'nitro-expo/install'")) {
    const text = readFileSync(entry, 'utf8')
    writeFileSync(entry, `// Must come first: installs Expo's runtime before any expo-* package loads.\nimport 'nitro-expo/install'\n${text}`)
    changes.push(`${relative(appRoot, entry)}: import 'nitro-expo/install'`)
  }

  console.log(changes.length === 0 ? 'nitro-expo: already set up.' : `nitro-expo: set up\n${changes.map((c) => `  - ${c}`).join('\n')}`)
  console.log('\nNext: add Expo modules (e.g. `bun add expo-haptics`), then `bun install` and build as usual.')
}

function installedManifest(name: string): Record<string, any> | undefined {
  const path = join(appRoot, 'node_modules', name, 'package.json')
  return existsSync(path) ? readJson(path) : undefined
}

function raiseIOSDeploymentTarget(): string[] {
  const iosDir = join(appRoot, 'ios')
  if (!existsSync(iosDir)) return []
  const changes: string[] = []
  for (const project of readdirSync(iosDir).filter((entry) => entry.endsWith('.xcodeproj'))) {
    const path = join(iosDir, project, 'project.pbxproj')
    if (!existsSync(path)) continue
    const text = readFileSync(path, 'utf8')
    const updated = text.replace(/IPHONEOS_DEPLOYMENT_TARGET = (\d+(?:\.\d+)?);/g, (match, value: string) => {
      const [major, minor = '0'] = value.split('.').map(Number) as [number, number?]
      return major > 16 || (major === 16 && Number(minor) >= 4) ? match : 'IPHONEOS_DEPLOYMENT_TARGET = 16.4;'
    })
    if (updated !== text) {
      writeFileSync(path, updated)
      changes.push(`ios/${project}: deployment target 16.4`)
    }
  }
  return changes
}
