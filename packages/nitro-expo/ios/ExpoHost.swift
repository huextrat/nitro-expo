import ExpoModulesCore
import Foundation
import os

private let log = Logger(subsystem: "nitro-expo", category: "host")

nonisolated(unsafe) private var moduleNamesStorage: UnsafeMutablePointer<CChar>?

/// Called by HybridExpoHost::install (cpp/HybridExpoHost.cpp) on the JS (main) thread.
/// Uses only public expo-modules-core API, the same calls ExpoReactNativeFactory makes:
/// AppContext(config:), useModulesProvider(_:), setRuntime(_:scheduler:dispatch:).
@_cdecl("nitroExpoInstall")
public func nitroExpoInstall(
  _ runtime: UnsafeMutableRawPointer,
  _ scheduler: UnsafeMutableRawPointer,
  _ dispatch: UnsafeRawPointer
) -> Bool {
  // One AppContext per JS runtime, including after a reload. The host keeps no reference to it:
  // AppContext.prepareRuntime() (run by setRuntime) stores it in a native state on `global.expo`,
  // which ties its lifetime to the runtime and runs its destroy() when the runtime is torn down
  // (expo-modules-core AppContext.swift, `NativeState`). Holding it here would keep a context bound
  // to a destroyed runtime alive, and returning early on a reload left the new runtime without Expo.
  let start = DispatchTime.now().uptimeNanoseconds
  let ms = { (from: UInt64) in Double(DispatchTime.now().uptimeNanoseconds - from) / 1e6 }
  let created = AppContext(config: nil)
  let afterCreate = DispatchTime.now().uptimeNanoseconds
  let context = created.useModulesProvider(NitroExpoModulesProvider())
  let afterProvider = DispatchTime.now().uptimeNanoseconds
  // Setting the runtime runs AppContext.prepareRuntime(): installs global.expo, its classes and
  // the `expo.modules` host object.
  context.setRuntime(runtime, scheduler: scheduler, dispatch: dispatch)
  log.info("AppContext steps: init \(Double(afterCreate - start) / 1e6, format: .fixed(precision: 3), privacy: .public) ms, modules \(Double(afterProvider - afterCreate) / 1e6, format: .fixed(precision: 3), privacy: .public) ms, setRuntime \(ms(afterProvider), format: .fixed(precision: 3), privacy: .public) ms")
  let elapsedMs = Double(DispatchTime.now().uptimeNanoseconds - start) / 1e6
  log.info("AppContext installed in \(elapsedMs, format: .fixed(precision: 3), privacy: .public) ms with modules: \(nitroExpoModuleNamesSwift().joined(separator: ", "), privacy: .public)")
  return true
}

@_cdecl("nitroExpoModuleNames")
public func nitroExpoModuleNames() -> UnsafePointer<CChar> {
  if moduleNamesStorage == nil {
    moduleNamesStorage = strdup(nitroExpoModuleNamesSwift().joined(separator: ","))
  }
  return UnsafePointer(moduleNamesStorage!)
}

private func nitroExpoModuleNamesSwift() -> [String] {
  return NitroExpoModulesProvider().getModuleClasses().map { entry in
    entry.name ?? String(describing: entry.module)
  }
}
