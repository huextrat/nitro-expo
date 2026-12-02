import { ExpoHost } from './ExpoHost.nitro'

type InstallableHost = ExpoHost & { install(): boolean }

let installed = false

/**
 * Creates Expo's AppContext on this runtime and defines `globalThis.expo` (with `expo.modules`).
 * Must run before any Expo module package is imported; `import 'nitro-expo/install'` does that.
 */
export function installExpoModules(): string[] {
  const host = new ExpoHost() as InstallableHost
  if (!installed) {
    installed = host.install()
  }
  return host.moduleNames
}

export { ExpoHost }
