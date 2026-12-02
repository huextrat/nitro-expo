// swift-tools-version: 6.4
// GENERATED from Package.template.swift by scripts/link.ts. Based on nitro-ui-cli templates/module/Package.swift,
// plus one target per Expo module that `link` builds and the ExpoModulesCoreHeaders dependency.

import Foundation
import PackageDescription

let name = "NitroExpo"
let generated = "nitrogen/generated"
let nitroDependencies: [Target.Dependency] = [
  .product(name: "NitroModules", package: "nitro-core")
]
// nitro-expo: Expo modules from expo-modules.json, linked under expo/ by scripts/link.ts.
let expoModules: [ExpoModule] = [/*@@EXPO_MODULES@@*/]
let expoCore: Target.Dependency = .product(name: "ExpoModulesCoreHeaders", package: "ExpoModulesCoreHeaders")
let cxxSettings: [CXXSetting] = [
  .define("DEBUG", .when(configuration: .debug)),
  .define("NDEBUG", .when(configuration: .release)),
  .disableWarning("nullability-extension"),
]
let swiftSources = ["ios", "\(generated)/apple/swift"]
let bridgeSources = ["c++", "NitroExpo-Swift-Cxx-Bridge.cpp", "NitroExpoAutolinking.cpp"]
// Handwritten C++ in cpp/ is shared with Android and compiles with the generated shared C++.
let userCxxSources = ["cpp"].filter(exists)
let cxxSources = ["\(generated)/shared/c++"] + userCxxSources
func userHeaderSearchPaths(relativeTo targetPath: String) -> [CXXSetting] {
  let packageDirectory = URL(fileURLWithPath: Context.packageDirectory)
  let targetComponents = packageDirectory.appendingPathComponent(targetPath).standardizedFileURL.pathComponents
  return userCxxSources.map { source in
    let sourceURL = packageDirectory.appendingPathComponent(source)
    var isDirectory: ObjCBool = false
    FileManager.default.fileExists(atPath: sourceURL.path, isDirectory: &isDirectory)
    let directory = isDirectory.boolValue ? sourceURL : sourceURL.deletingLastPathComponent()
    let headerComponents = directory.standardizedFileURL.pathComponents
    let commonCount = zip(targetComponents, headerComponents).prefix { $0.0 == $0.1 }.count
    let relativeComponents =
      Array(repeating: "..", count: targetComponents.count - commonCount)
      + headerComponents.dropFirst(commonCount)
    return .headerSearchPath(relativeComponents.isEmpty ? "." : relativeComponents.joined(separator: "/"))
  }
}

// Bare-host integration. Nitrogen generates the bindings; this manifest owns the targets.
let package = Package(
  name: name,
  platforms: [.iOS("16.4"), .macOS("13.4")],
  products: [
    .library(name: name, targets: ["\(name)Cxx", name, "\(name)SwiftBridge"])
  ],
  dependencies: [
    .package(path: "../nitro-core"),
    .package(path: "expo/ExpoModulesCoreHeaders"),
  ],
  targets: [
    .target(
      name: "\(name)Cxx",
      dependencies: nitroDependencies,
      path: ".",
      exclude: excludes(in: ".", keeping: cxxSources),
      sources: cxxSources,
      publicHeadersPath: "\(generated)/shared/c++/include",
      cxxSettings: cxxSettings + userHeaderSearchPaths(relativeTo: ".")
    ),
    .target(
      name: "\(name)AppleCxx",
      dependencies: [.target(name: "\(name)Cxx")] + nitroDependencies,
      path: "\(generated)/apple/\(name)AppleCxx",
      cxxSettings: cxxSettings
    ),
    .target(
      name: name,
      dependencies: [.target(name: "\(name)AppleCxx"), expoCore] + nitroDependencies
        + expoModules.map { .target(name: $0.target) },
      path: ".",
      exclude: excludes(in: ".", keeping: swiftSources),
      sources: swiftSources,
      cxxSettings: cxxSettings,
      swiftSettings: [
        // UIKit implementations run synchronously on the host's main thread.
        .swiftLanguageMode(.v5),
        .unsafeFlags(["-strict-concurrency=minimal"]),
        .enableUpcomingFeature("InternalImportsByDefault"),
        .enableUpcomingFeature("MemberImportVisibility"),
        .interoperabilityMode(.Cxx),
        .unsafeFlags(["-Xcc", "-iapinotes-modules", "-Xcc", "\(Context.packageDirectory)/expo/ExpoModulesCoreHeaders/generated/apinotes"]),
        .unsafeFlags(["-Xfrontend", "-clang-header-expose-decls=has-expose-attr-or-stdlib"]),
        .unsafeFlags([
          "-Xfrontend", "-clang-header-expose-module",
          "-Xfrontend", "NitroModules=NitroModules-Swift.h",
        ]),
      ]
    ),
    .target(
      name: "\(name)SwiftBridge",
      dependencies: [.target(name: name), .target(name: "\(name)AppleCxx")] + nitroDependencies,
      path: "\(generated)/apple",
      exclude: excludes(in: "\(generated)/apple", keeping: bridgeSources) + ["c++/include"],
      sources: bridgeSources,
      publicHeadersPath: "c++/include",
      cxxSettings: cxxSettings + userHeaderSearchPaths(relativeTo: "\(generated)/apple") + [
        .unsafeFlags(["-I${GENERATED_MODULEMAP_DIR}", "-fno-modules"])
      ]
    ),
  ] + expoModules.filter(\.objc).map { module in
    // The Objective-C half of a mixed module (see scripts/link.ts, linkObjcTarget), vended as the
    // clang module `module.target` that the Swift half imports as its underlying module.
    // No dependency on ExpoModulesCore: like Expo's own spm.config.json objc targets, the Objective-C
    // half only uses system frameworks, and depending on the core would expose its clang module twice.
    .target(
      name: "\(module.target)ObjC",
      path: "expo/objc/\(module.target)",
      sources: ["src"],
      publicHeadersPath: "include",
      cSettings: [.headerSearchPath("include/\(module.target)")]
    )
  } + expoModules.map { module in
    // The module's own ios/ sources, unchanged. Same settings as its podspec (Swift 5 mode).
    .target(
      name: module.target,
      dependencies: [expoCore] + (module.objc ? [.target(name: "\(module.target)ObjC")] : []),
      path: "expo/\(module.module)/ios",
      exclude: module.exclude,
      // Swift 5 mode as in its podspec; C++ interop because ExpoModulesJSI is built from source
      // without library evolution (see ExpoModulesCoreHeaders/Package.template.swift).
      swiftSettings: [
        .swiftLanguageMode(.v5), .interoperabilityMode(.Cxx),
        // CocoaPods builds each pod as a framework whose generated umbrella header imports UIKit,
        // so module sources may use Foundation/UIKit types without importing them
        // (e.g. expo-clipboard/ios/NSAttributedString+utilities.swift). Same implicit import here.
        .unsafeFlags(["-Xfrontend", "-import-module", "-Xfrontend", "UIKit"]),
        .unsafeFlags(["-Xcc", "-iapinotes-modules", "-Xcc", "\(Context.packageDirectory)/expo/ExpoModulesCoreHeaders/generated/apinotes"]),
      ] + (module.objc ? [.unsafeFlags(["-import-underlying-module"])] : [])
    )
  },
  cxxLanguageStandard: .cxx20
)

struct ExpoModule {
  let module: String
  let target: String
  let exclude: [String]
  /// Has an Objective-C half (generated target `<target>ObjC`).
  let objc: Bool
}

func exists(_ path: String) -> Bool {
  FileManager.default.fileExists(
    atPath: URL(fileURLWithPath: Context.packageDirectory).appendingPathComponent(path).path
  )
}

func excludes(in path: String, keeping sources: [String]) -> [String] {
  var parents: Set<String> = [""]
  for source in sources {
    var components = source.split(separator: "/").dropLast()
    while !components.isEmpty {
      parents.insert(components.joined(separator: "/"))
      components = components.dropLast()
    }
  }
  let root = URL(fileURLWithPath: Context.packageDirectory).appendingPathComponent(path)
  return parents.sorted().flatMap { parent in
    let entries =
      (try? FileManager.default.contentsOfDirectory(
        atPath: root.appendingPathComponent(parent).path)) ?? []
    return entries.sorted().compactMap { entry in
      let entryPath = parent.isEmpty ? entry : "\(parent)/\(entry)"
      return entry.hasPrefix(".") || sources.contains(entryPath) || parents.contains(entryPath)
        ? nil : entryPath
    }
  }
}
