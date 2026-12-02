// Links the installed Expo packages into this module so SwiftPM can build them unchanged.
//
// Layout produced (all symlinks, nothing is copied or patched):
//   expo/<npm-name>                               -> <app>/node_modules/<npm-name>   (one per linked module)
//   expo/ExpoModulesCoreHeaders/upstream/<pkg>    -> <app>/node_modules/<pkg>         (expo-modules-core, -macros)
//   expo/ExpoModulesJSI/upstream/expo-modules-jsi -> <app>/node_modules/expo-modules-jsi
//
// Expo's own SwiftPM integration uses the same trick (expo/scripts/spm/README.md, "direct/"):
// each module's checked-in Package.swift depends on `../ExpoModulesCoreHeaders`, which SwiftPM
// resolves lexically from the symlink. Here that sibling is our compat package.
//
// Usage: bun <this file> [appRoot]   (defaults to the current directory)
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative, resolve } from 'node:path'

const moduleRoot = resolve(import.meta.dir, '..')
const appRoot = resolve(process.argv[2] ?? process.cwd())

// Which Expo modules to build. The app's dependencies are scanned for Expo modules (packages with an
// expo-module.config.json); compatibility.json says, per platform, which ones are known to work.
// The app can adjust that in its package.json: "nitroExpo": { "include": [...], "exclude": [...] }.
type Platform = 'ios' | 'android'
type Status = 'supported' | 'untested' | 'unsupported'
type Compatibility = {
  modules: Record<string, {
    ios?: Status
    android?: Status
    notes?: Partial<Record<Platform, string>>
    // Folders of the module's ios/ directory that are not compiled, each with its reason.
    iosExclude?: Record<string, string>
  }>
}
const compatibility = JSON.parse(readFileSync(join(moduleRoot, 'compatibility.json'), 'utf8')) as Compatibility
const appManifest = JSON.parse(readFileSync(join(appRoot, 'package.json'), 'utf8'))
const appConfig = (appManifest.nitroExpo ?? {}) as { include?: string[]; exclude?: string[] }
const expoModules = Object.keys({ ...appManifest.dependencies, ...appManifest.optionalDependencies }).filter((name) => {
  if (name === 'expo' || name === 'expo-modules-core' || appConfig.exclude?.includes(name)) return false
  try {
    return existsSync(join(packageDir(name), 'expo-module.config.json'))
  } catch {
    return false
  }
}).sort()
const report = new Map<string, Partial<Record<Platform, string>>>()
function note(name: string, platform: Platform, text: string) {
  report.set(name, { ...report.get(name), [platform]: text })
}
/** Whether to build `name` for `platform`, recording why not in the report. */
function wanted(name: string, platform: Platform): boolean {
  const known = compatibility.modules[name]
  const status = known?.[platform]
  if (appConfig.include?.includes(name)) return true
  if (known === undefined) return true // not a known Expo SDK module (e.g. a local Expo module): try it
  if (status === 'supported') return true
  const why = known.notes?.[platform] ?? (status === 'untested' ? 'not tested yet' : 'not supported')
  const hint = status === 'untested' ? ' Add it to "nitroExpo.include" in package.json to try it.' : ''
  note(name, platform, `skipped (${status}): ${why}${hint}`)
  return false
}

function packageDir(name: string, from = appRoot): string {
  const req = createRequire(join(from, 'package.json'))
  return dirname(req.resolve(`${name}/package.json`))
}

function link(path: string, target: string) {
  if (existsSync(path) || isSymlink(path)) {
    if (isSymlink(path) && readlinkSync(path) === target) return
    rmSync(path, { recursive: true, force: true })
  }
  mkdirSync(dirname(path), { recursive: true })
  symlinkSync(target, path)
}

function isSymlink(path: string) {
  try {
    return lstatSync(path).isSymbolicLink()
  } catch {
    return false
  }
}

const expoDir = join(moduleRoot, 'expo')
const headersDir = join(expoDir, 'ExpoModulesCoreHeaders')
const jsiDir = join(expoDir, 'ExpoModulesJSI')

// 1. Core packages, resolved the way expo-modules-core itself resolves them.
// The real expo-modules-core is installed under the alias `expo-modules-core-native` (native
// sources); the name `expo-modules-core` resolves to the JS stand-in in JS.
// The real expo-modules-core, for its native sources: a dependency of nitro-expo itself, installed under
// an alias because the name `expo-modules-core` belongs to the JS stand-in in the app.
const core = packageDir('expo-modules-core-native', moduleRoot)
link(join(headersDir, 'upstream/expo-modules-core'), core)
rmSync(join(headersDir, 'upstream/expo-modules-jsi'), { force: true }) // now in its own package, below
link(join(jsiDir, 'upstream/expo-modules-jsi'), packageDir('expo-modules-jsi', core))
link(join(headersDir, 'upstream/expo-modules-macros'), packageDir('expo-modules-macros', core))

// 1b. Flattened `<ExpoModulesCore/X.h>` include tree and the clang module `ExpoModulesCore`, which the
//     Swift target imports as its underlying module (SwiftPM has no mixed Swift/ObjC targets).
const coreIOS = join(core, 'ios')
const includeDir = join(headersDir, 'include/ExpoModulesCore')
rmSync(join(headersDir, 'include'), { recursive: true, force: true })
mkdirSync(includeDir, { recursive: true })
const skipDirs = new Set(['Tests', 'Benchmarks', 'Worklets', 'WorkletsAdapter', 'WorkletsTests'])
const headers: string[] = []
const walkHeaders = (d: string, rel: string) => {
  for (const entry of readdirSync(d, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!skipDirs.has(entry.name)) walkHeaders(join(d, entry.name), join(rel, entry.name))
    } else if (entry.name.endsWith('.h')) {
      link(join(includeDir, entry.name), join(d, entry.name))
      headers.push(join(rel, entry.name))
    }
  }
}
walkHeaders(coreIOS, '')
// common/cpp is shared with Android; CocoaPods flattens its headers too (minus Fabric).
skipDirs.add('fabric')
walkHeaders(join(core, 'common/cpp'), '')
const umbrella = JSON.parse(readFileSync(join(headersDir, 'umbrella.json'), 'utf8')) as { headers: string[] }
writeFileSync(join(headersDir, 'include/ExpoModulesCore/ExpoModulesCoreCompat.h'),
  '// Generated by nitro-expo scripts/link.ts. ObjC headers of expo-modules-core visible to Swift.\n' +
  umbrella.headers
    .filter((h) => {
      const present = existsSync(join(includeDir, h))
      if (!present && process.env.NITRO_EXPO_VERBOSE) console.warn(`nitro-expo: umbrella header ${h} is not in this expo-modules-core version, skipped`)
      return present
    })
    .map((h) => `#import <ExpoModulesCore/${h}>`)
    .join('\n') + '\n')
writeFileSync(join(headersDir, 'include/module.modulemap'),
  'module ExpoModulesCore {\n  umbrella header "ExpoModulesCore/ExpoModulesCoreCompat.h"\n  export *\n}\n')

// 1c. expo-modules-jsi's API notes are keyed by the clang module `jsi`. NitroUI's Hermes declares the
//     same headers in the module `HermesJSI`, so the notes are re-keyed (content unchanged).
const notes = readFileSync(join(packageDir('expo-modules-jsi', core), 'apple/APINotes/jsi.apinotes'), 'utf8')
mkdirSync(join(headersDir, 'generated/apinotes'), { recursive: true })
writeFileSync(join(headersDir, 'generated/apinotes/HermesJSI.apinotes'), notes.replace(/^Name: jsi$/m, 'Name: HermesJSI'))

// 1c'. `<ExpoModulesJSI/X.h>`: the public C++ headers that Expo ships inside its xcframework.
link(join(headersDir, 'generated/headers/ExpoModulesJSI'), join(packageDir('expo-modules-jsi', core), 'apple/Sources/ExpoModulesJSI-Cxx/include/Public'))

// 1d. Explicit source lists for Package.swift (the manifest sandbox can't list directories behind
//     the node_modules symlinks, and SwiftPM rejects a target that mixes Swift and ObjC files).
const selection = JSON.parse(readFileSync(join(headersDir, 'core-sources.json'), 'utf8')) as {
  swiftExcludeDirs: Record<string, string>
  swiftExcludeFiles: Record<string, string>
  objcSources: string[]
}
const swiftSources: string[] = []
const walkSwift = (d: string, rel: string) => {
  for (const entry of readdirSync(d, { withFileTypes: true })) {
    const r = rel === '' ? entry.name : `${rel}/${entry.name}`
    if (entry.isDirectory()) {
      if (!(r in selection.swiftExcludeDirs)) walkSwift(join(d, entry.name), r)
    } else if (entry.name.endsWith('.swift') && !(r in selection.swiftExcludeFiles)) {
      swiftSources.push(`upstream/expo-modules-core/ios/${r}`)
    }
  }
}
walkSwift(coreIOS, '')
swiftSources.sort()
writeFileSync(join(headersDir, 'generated/sources.json'), JSON.stringify({
  swift: swiftSources,
  objc: selection.objcSources.map((f) => `upstream/expo-modules-core/ios/${f}`),
}, null, 2) + '\n')

// 2. Linked modules. Their own Package.swift is NOT used: its contract changed within SDK 58
//    (58.0.7 on npm declares no dependencies and expects Expo's plugin to inject them; later
//    revisions depend on `../ExpoModulesCoreHeaders`). nitro-expo/Package.swift declares one target
//    per module instead, over the module's unchanged `ios/` sources.
const keep = new Set(['ExpoModulesCoreHeaders', 'ExpoModulesJSI', 'modules.generated.json'])
const providers: { module: string; target: string; classes: string[]; exclude: string[]; objc: boolean }[] = []
const objcRoot = join(expoDir, 'objc')
rmSync(objcRoot, { recursive: true, force: true })
keep.add('objc')
for (const name of expoModules.filter((m) => existsSync(join(packageDir(m), 'ios')) && wanted(m, 'ios'))) {
  const dir = packageDir(name)
  keep.add(name)
  link(join(expoDir, name), dir)
  const iosDir = join(dir, 'ios')
  const allFiles = listFiles(iosDir)
  const skipped = Object.keys(compatibility.modules[name]?.iosExclude ?? {})
  const files = allFiles.filter((f) => !skipped.some((folder) => f.startsWith(`${folder}/`)))
  const nonSwift = allFiles.filter((f) => !files.includes(f) || !f.endsWith('.swift'))
  const target = targetName(dir)
  const objc = linkObjcTarget(name, dir, target, files)
  providers.push({ module: name, target, classes: findModuleClasses(iosDir), exclude: nonSwift, objc })
  note(name, 'ios', objc ? 'linked (Swift + Objective-C)' : 'linked')
}

// A module that mixes Swift and Objective-C (CocoaPods builds both into one module) gets the split
// that Expo's own spm.config.json declares: an Objective-C target vended as a clang module named like
// the Swift module, which the Swift target imports with -import-underlying-module (the same technique
// as ExpoModulesCore). Its sources stay in node_modules: expo/objc/<target>/ only holds links to them,
// plus the module map. Returns whether the module has such a target.
function linkObjcTarget(name: string, dir: string, target: string, files: string[]): boolean {
  if (!files.some((f) => /\.(m|mm|c|cpp)$/.test(f))) return false
  const spm = join(dir, 'spm.config.json')
  const product = existsSync(spm) ? JSON.parse(readFileSync(spm, 'utf8')).products?.[0] : undefined
  const objcTarget = product?.targets?.find((t: { type: string }) => t.type === 'objc')
  if (!objcTarget?.path) {
    throw new Error(`${name}: Objective-C sources without an objc target in spm.config.json; not supported yet.`)
  }
  const moduleName: string = objcTarget.moduleName ?? target
  if (moduleName !== target) {
    throw new Error(`${name}: the objc target's module (${moduleName}) differs from the Swift module (${target}).`)
  }
  const sourceDir = join(dir, objcTarget.path)
  const objcFiles = listFiles(sourceDir)
  const out = join(objcRoot, target)
  const headers = objcFiles.filter((f) => f.endsWith('.h'))
  for (const file of objcFiles.filter((f) => /\.(m|mm|c|cpp)$/.test(f))) link(join(out, 'src', file), join(sourceDir, file))
  for (const file of headers) link(join(out, 'include', moduleName, file), join(sourceDir, file))
  writeFileSync(join(out, 'include', `${moduleName}-umbrella.h`), headers.map((h) => `#import <${moduleName}/${h}>`).join('\n') + '\n')
  writeFileSync(join(out, 'include', 'module.modulemap'),
    `module ${moduleName} {\n  umbrella header "${moduleName}-umbrella.h"\n  export *\n}\n`)
  return true
}
for (const entry of readdirSync(expoDir)) {
  if (!keep.has(entry)) rmSync(join(expoDir, entry), { recursive: true, force: true })
}

// 3. Module list for the generated ExpoModulesProvider (see ios/ExpoModulesProvider.swift).
//    A syntactic scan. Expo's autolinking runs `ExpoModulesMacros scan-packages` instead.
writeFileSync(join(moduleRoot, 'expo/modules.generated.json'), JSON.stringify(providers, null, 2) + '\n')
mkdir_p(join(moduleRoot, 'ios/generated'))
writeFileSync(
  join(moduleRoot, 'ios/generated/ExpoModulesProvider.swift'),
  `// Generated by nitro-expo scripts/link.ts. Equivalent of the ExpoModulesProvider that Expo autolinking
// generates in a React Native app target.
import ExpoModulesCore
${providers.map((p) => `import ${p.target}`).join('\n')}

// Registered with the Objective-C runtime as \`ExpoModulesProvider\`, the name AppContext looks up when it is
// created (AppContext.modulesProvider(), for its code-signing entitlements). Without it every lookup
// misses and AppContext falls back to scanning Bundle.allFrameworks, which costs ~1-2.5 s at startup.
@objc(ExpoModulesProvider)
final class NitroExpoModulesProvider: ModulesProvider {
  override func getModuleClasses() -> [ExpoModuleTupleType] {
    return [
${providers.flatMap((p) => p.classes.map((c) => `      (module: ${c}.self, name: nil),`)).join('\n')}
    ]
  }
}
`
)

function mkdir_p(path: string) {
  mkdirSync(path, { recursive: true })
}

function listFiles(dir: string, rel = ''): string[] {
  const out: string[] = []
  for (const entry of readdirSync(join(dir, rel), { withFileTypes: true })) {
    const r = rel === '' ? entry.name : `${rel}/${entry.name}`
    if (entry.isDirectory()) out.push(...listFiles(dir, r))
    else out.push(r)
  }
  return out
}

// The Swift module name the sources expect: the spm.config.json product, else the podspec name.
function targetName(dir: string): string {
  const spm = join(dir, 'spm.config.json')
  if (existsSync(spm)) {
    const product = JSON.parse(readFileSync(spm, 'utf8')).products?.[0]
    const swift = product?.targets?.find((t: { type: string }) => t.type === 'swift')
    if (swift?.name) return swift.name
  }
  const podspec = readdirSync(join(dir, 'ios')).find((f) => f.endsWith('.podspec'))
  if (podspec) return podspec.replace(/\.podspec$/, '')
  throw new Error(`Cannot determine the Swift module name of ${dir}`)
}

function findModuleClasses(dir: string): string[] {
  const classes: string[] = []
  const walk = (d: string) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const path = join(d, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.name.endsWith('.swift')) {
        const source = readFileSync(path, 'utf8')
        // `@ExpoModule` macro style, or the classic `class X: Module` with `definition()`.
        const re = /(?:@ExpoModule(?:\([^)]*\))?\s+)?(?:public\s+|open\s+)?(?:final\s+)?class\s+(\w+)\s*:\s*Module\b/g
        for (const match of source.matchAll(re)) classes.push(match[1]!)
      }
    }
  }
  if (existsSync(dir)) walk(dir)
  return classes
}

// 4. Manifests. SwiftPM caches a manifest by its own content, so the lists are written into it.
const lit = (items: string[]) => items.map((i) => JSON.stringify(i)).join(', ')
const coreTemplate = readFileSync(join(headersDir, 'Package.template.swift'), 'utf8')
writeFileSync(join(headersDir, 'Package.swift'), coreTemplate
  .replace('/*@@SWIFT_SOURCES@@*/', lit(swiftSources))
  .replace('@@SWIFT_SYNTAX_VERSION@@', swiftSyntaxVersion())
  .replace('@@EXPO_MODULES_CORE_VERSION@@', JSON.parse(readFileSync(join(core, 'package.json'), 'utf8')).version)
  .replace('/*@@OBJC_SOURCES@@*/', lit(selection.objcSources.map((f) => `upstream/expo-modules-core/ios/${f}`))))
writeFileSync(join(jsiDir, 'Package.swift'), readFileSync(join(jsiDir, 'Package.template.swift'), 'utf8'))
const moduleTemplate = readFileSync(join(moduleRoot, 'Package.template.swift'), 'utf8')
writeFileSync(join(moduleRoot, 'Package.swift'), moduleTemplate.replace('/*@@EXPO_MODULES@@*/',
  providers.map((p) => `ExpoModule(module: ${JSON.stringify(p.module)}, target: ${JSON.stringify(p.target)}, exclude: [${lit(p.exclude)}], objc: ${p.objc})`).join(', ')))

// 5. Android (read by android/nitro-ui.gradle). Expo Modules v2 runs without React Native, so only
//    v2 modules are supported; a module still written against the legacy ModuleDefinition API needs
//    expo-modules-core's legacy runtime, which nitro-expo does not host (see docs/ARCHITECTURE.md).
const androidDir = join(moduleRoot, 'android')
const coreJava = join(core, 'android/src/main/java')
const androidCore = JSON.parse(readFileSync(join(androidDir, 'core-sources.json'), 'utf8')) as { kotlin: string[] }
const generatedCore = join(androidDir, 'generated/expo-modules-core')
rmSync(generatedCore, { recursive: true, force: true })
for (const file of androidCore.kotlin) link(join(generatedCore, file), join(coreJava, file))
const coreGradle = readFileSync(join(core, 'android/build.gradle'), 'utf8')
const gradleValue = (re: RegExp, what: string) => {
  const match = coreGradle.match(re)
  if (!match) throw new Error(`Cannot read ${what} from expo-modules-core/android/build.gradle`)
  return match[1]!
}
const androidModules: { module: string; java: string; manifest?: string; res?: string; dependencies: string[] }[] = []
// Maven dependencies a module declares in its own android/build.gradle (NitroUI never applies that file),
// e.g. expo-application's `implementation 'com.android.installreferrer:installreferrer:2.2'`.
// Only literal group:artifact:version coordinates; React Native is provided by the shims instead.
function gradleDependencies(dir: string): string[] {
  const gradle = join(dir, 'android/build.gradle')
  if (!existsSync(gradle)) return []
  const out: string[] = []
  for (const match of readFileSync(gradle, 'utf8').matchAll(/^\s*(?:implementation|api)\s*\(?\s*["']([\w.-]+:[\w.-]+:[\w.+-]+)["']/gm)) {
    if (!match[1]!.startsWith('com.facebook.react:')) out.push(match[1]!)
  }
  return out
}
const androidSkipped: { module: string; reason: string }[] = []
for (const name of expoModules.filter((m) => wanted(m, 'android'))) {
  const dir = packageDir(name)
  const java = join(dir, 'android/src/main/java')
  if (!existsSync(java)) continue
  const kotlin = listFiles(java).map((f) => readFileSync(join(java, f), 'utf8')).join('\n')
  if (!kotlin.includes('io.github.expo.modules.v2')) {
    androidSkipped.push({ module: name, reason: 'legacy expo-modules-core API (ModuleDefinition), not Expo Modules v2' })
    continue
  }
  if (kotlin.includes('expo.modules.kotlin.modules.ModuleDefinition')) {
    androidSkipped.push({ module: name, reason: 'mixes Expo Modules v2 with the legacy expo-modules-core API (ModuleDefinition)' })
    continue
  }
  const manifest = join(dir, 'android/src/main/AndroidManifest.xml')
  const res = join(dir, 'android/src/main/res')
  androidModules.push({
    module: name,
    java,
    manifest: existsSync(manifest) ? manifest : undefined,
    res: existsSync(res) ? res : undefined,
    dependencies: gradleDependencies(dir),
  })
}
writeFileSync(join(androidDir, 'generated/expo.json'), JSON.stringify({
  expoModulesV2Version: gradleValue(/expoModulesV2Version\s*=\s*"([^"]+)"/, 'expoModulesV2Version'),
  pikaVersion: gradleValue(/io\.github\.expo\.pika:pika-api:([^"']+)/, 'the pika-api version'),
  // Expo's consumer R8 rules (Expo Modules v2 runtime, module enums...), applied unchanged.
  proguardRules: join(core, 'android/proguard-rules.pro'),
  modules: androidModules,
  skipped: androidSkipped,
}, null, 2) + '\n')
for (const m of androidModules) note(m.module, 'android', 'linked')
for (const skipped of androidSkipped) note(skipped.module, 'android', `skipped: ${skipped.reason}`)

const coreVersion = JSON.parse(readFileSync(join(core, 'package.json'), 'utf8')).version
console.log(`nitro-expo: expo-modules-core ${coreVersion}, ${expoModules.length} Expo module(s) in dependencies`)
for (const name of expoModules) {
  const entry = report.get(name) ?? {}
  console.log(`  ${name}`)
  console.log(`    iOS:     ${entry.ios ?? 'skipped: no iOS sources'}`)
  console.log(`    Android: ${entry.android ?? 'skipped: no Android sources'}`)
}

function swiftSyntaxVersion(): string {
  const resolved = JSON.parse(readFileSync(join(headersDir, 'upstream/expo-modules-macros/Package.resolved'), 'utf8'))
  const pin = resolved.pins.find((p: { identity: string }) => p.identity === 'swift-syntax')
  return pin.state.version
}
