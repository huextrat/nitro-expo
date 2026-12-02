import { Android, Apple, type HybridObject } from 'nitro-core'

export * from '#nitro/ExpoHost'

/**
 * Hosts Expo's AppContext on NitroUI's Hermes runtime.
 * The real entry point, `install()`, is a raw JSI method registered by the C++ implementation
 * (it needs the `jsi::Runtime`), so it is not part of this generated spec.
 */
@Apple({ language: 'c++', implementation: { className: 'HybridExpoHost', include: '"HybridExpoHost.hpp"' } })
@Android({ language: 'c++', implementation: { className: 'HybridExpoHost', include: '"HybridExpoHost.hpp"' } })
export declare class ExpoHost extends HybridObject {
  public constructor()
  /** Names of the Expo modules compiled into the app. */
  readonly moduleNames: string[]
}
