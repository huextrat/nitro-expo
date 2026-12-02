// swift-tools-version: 6.2
//
// nitro-expo's replacement for Expo's generated `ExpoModulesCoreHeaders` package.
//
// Expo module manifests (e.g. expo-haptics/Package.swift) depend on `../ExpoModulesCoreHeaders` and
// `import ExpoModulesCore`. In a React Native app, Expo's SwiftPM plugin provides that package as
// precompiled xcframeworks linked against React Native. Here it builds the same upstream sources,
// unchanged, against NitroUI's Hermes:
//
//   jsi                  re-exports NitroUI's HermesJSI under the module name Expo imports
//   ExpoModulesJSI-Cxx   upstream expo-modules-jsi C++ (JSI only)
//   ExpoModulesJSI       upstream expo-modules-jsi Swift (Swift 6, C++ interop, library evolution)
//   React                inert stand-in for the ~15 React symbols the non-view core names
//   ExpoModulesCoreObjC  upstream ObjC half of expo-modules-core, vended as clang module `ExpoModulesCore`
//   ExpoModulesCore      upstream Swift half, built with `-import-underlying-module` (SwiftPM has no
//                        mixed-language targets)
//
// GENERATED from Package.template.swift by scripts/link.ts (source lists from core-sources.json),
// so that SwiftPM, which caches manifests by content, sees every change. Relative package paths resolve from the wrapper NitroUI creates at
// `<app>/.nitro/native/app-nitroexpo/expo/ExpoModulesCoreHeaders`, where `../../../nitro-hermes` is
// NitroUI's own Hermes package.
import CompilerPluginSupport
import Foundation
import PackageDescription

let here = Context.packageDirectory
let sources = Sources(swift: [/*@@SWIFT_SOURCES@@*/], objc: [/*@@OBJC_SOURCES@@*/])
let jsiRoot = "upstream/expo-modules-jsi/apple/Sources"

let package = Package(
  name: "ExpoModulesCoreHeaders",
  // iOS 16.4, as upstream: Swift needs it for the C++ reference types ExpoModulesJSI imports.
  // NitroUI 0.2.0 hardcodes iOS 16.0 for the app package (nitro-ui-cli/src/appPackage.ts:22), so the
  // app patches that line (patches/nitro-ui-cli@0.2.0.patch) and raises its deployment target.
  platforms: [.iOS("16.4"), .macOS("13.4")],
  products: [
    .library(name: "ExpoModulesCoreHeaders", targets: ["ExpoModulesCore"])
  ],
  dependencies: [
    .package(path: "../../../nitro-hermes"),
    // For the Swift macro plugin, built from expo-modules-macros' unchanged sources. Same pin as
    // its Package.resolved.
    .package(url: "https://github.com/swiftlang/swift-syntax.git", exact: "@@SWIFT_SYNTAX_VERSION@@"),
  ],
  targets: [
    // expo-modules-macros: targets declared here rather than through its manifest, whose layout
    // changed across SDK 58 patches (no product in 0.22; in 0.29 the product holds the macro target,
    // which makes Xcode link host-only code into the iOS app; fixed upstream in 0.42).
    .target(
      name: "ExpoModulesMacrosCore",
      dependencies: [
        .product(name: "SwiftSyntax", package: "swift-syntax"),
        .product(name: "SwiftSyntaxBuilder", package: "swift-syntax"),
        .product(name: "SwiftSyntaxMacros", package: "swift-syntax"),
        .product(name: "SwiftDiagnostics", package: "swift-syntax"),
        .product(name: "SwiftParser", package: "swift-syntax"),
        .product(name: "_SwiftCompilerPluginMessageHandling", package: "swift-syntax"),
      ],
      path: "upstream/expo-modules-macros/apple/Sources/ExpoModulesMacrosCore"
    ),
    .macro(
      name: "ExpoModulesMacros",
      dependencies: [
        "ExpoModulesMacrosCore",
        .product(name: "SwiftSyntax", package: "swift-syntax"),
        .product(name: "SwiftSyntaxBuilder", package: "swift-syntax"),
        .product(name: "SwiftSyntaxMacros", package: "swift-syntax"),
        .product(name: "SwiftDiagnostics", package: "swift-syntax"),
        .product(name: "SwiftParser", package: "swift-syntax"),
        .product(name: "SwiftCompilerPlugin", package: "swift-syntax"),
      ],
      path: "upstream/expo-modules-macros/apple/Sources/ExpoModulesMacros"
    ),
    .target(
      name: "ExpoModulesMacrosPlugin",
      dependencies: ["ExpoModulesMacros"],
      path: "overlay/macros-plugin"
    ),
    .target(
      name: "jsi",
      dependencies: [.product(name: "HermesJSI", package: "nitro-hermes")],
      path: "shims/jsi",
      publicHeadersPath: "include"
    ),
    .target(
      name: "ExpoModulesJSI-Cxx",
      dependencies: [
        "jsi",
        .product(name: "HermesJSI", package: "nitro-hermes"),
        .product(name: "Hermes", package: "nitro-hermes"),
      ],
      path: "\(jsiRoot)/ExpoModulesJSI-Cxx",
      cxxSettings: [
        .headerSearchPath("include/Public"),
        // shims/jsi/include holds cxxreact/ReactNativeVersion.h, read by IRuntimeCompat.h.
        .unsafeFlags(["-fexceptions", "-frtti", "-I\(here)/shims/jsi/include"]),
      ]
    ),
    .target(
      name: "ExpoModulesJSI",
      dependencies: ["ExpoModulesJSI-Cxx", "jsi"],
      path: "\(jsiRoot)/ExpoModulesJSI",
      swiftSettings: [
        .swiftLanguageMode(.v6),
        .interoperabilityMode(.Cxx),
        .enableUpcomingFeature("NonisolatedNonsendingByDefault"),
        .enableUpcomingFeature("InferIsolatedConformances"),
        .unsafeFlags([
          // Upstream builds this with -enable-library-evolution so that modules don't need C++
          // interop. Swift 6.4.2 (Xcode 27.2) then crashes in SILGen on expo-modules-core's
          // `switch consume result` over a resilient ~Copyable JavaScriptValue
          // (Core/Functions/AsyncFunctionDefinition.swift:196). nitro-expo builds everything from
          // source with C++ interop instead, which every NitroUI module already uses.
          "-Xfrontend", "-clang-header-expose-decls=has-expose-attr",
          "-Xcc", "-iapinotes-modules", "-Xcc", "\(here)/generated/apinotes",
          "-Xcc", "-I\(here)/shims/jsi/include",
          // WORKAROUND (draft upstream issue in REPORT.md): JavaScriptActor.checkIsolated() asserts
          // that the JS thread is React Native's "com.facebook.react.runtime.JavaScript" thread
          // (Runtime/JavaScriptActor.swift). NitroUI runs JS on the main thread, so every Debug
          // dynamic isolation check traps. Release builds of Expo compile the assert out; do the
          // same here for this module only. Remove once the host can supply the check.
          "-assert-config", "Release",
        ]),
      ]
    ),
    .target(
      name: "React",
      path: "shims/React",
      publicHeadersPath: "include"
    ),
    .target(
      name: "ExpoModulesCoreObjC",
      dependencies: ["React", "jsi", .product(name: "HermesJSI", package: "nitro-hermes")],
      path: ".",
      sources: sources.objc + ["overlay/objc"],
      publicHeadersPath: "include",
      cSettings: [
        .headerSearchPath("include/ExpoModulesCore"),
        .headerSearchPath("upstream/expo-modules-core/common/cpp/JSI"),
        .headerSearchPath("upstream/expo-modules-core/common/cpp"),
        .headerSearchPath("shims/React/include"),
        .define("EXPO_MODULES_CORE_VERSION", to: "58.0.26"),
        .define("REACT_NATIVE_TARGET_VERSION", to: "0"),
      ],
      cxxSettings: [
        .headerSearchPath("include/ExpoModulesCore"),
        .headerSearchPath("upstream/expo-modules-core/common/cpp/JSI"),
        .headerSearchPath("upstream/expo-modules-core/common/cpp"),
        .headerSearchPath("shims/React/include"),
        .headerSearchPath("generated/headers"),
        .unsafeFlags(["-fexceptions", "-frtti"]),
      ]
    ),
    .target(
      name: "ExpoModulesCore",
      dependencies: [
        "ExpoModulesCoreObjC",
        "ExpoModulesJSI",
        "React",
        "ExpoModulesMacrosPlugin",
      ],
      path: ".",
      sources: sources.swift + ["overlay/swift"],
      // Same Swift settings as ExpoModulesCore.podspec (swift_version 6.0, wholemodule, no
      // upcoming features).
      swiftSettings: [
        .swiftLanguageMode(.v6),
        .interoperabilityMode(.Cxx),
        // No library evolution here: with it, Swift 6.4.2 (Xcode 27.2) crashes in SILGen on
        // Core/Functions/AsyncFunctionDefinition.swift (`switch consume result`). Not needed for
        // source builds: only ExpoModulesJSI must hide its C++ interop.
        .unsafeFlags(["-import-underlying-module"]),
        // Same API notes as ExpoModulesJSI: its serialized SIL refers to jsi types, which must be
        // imported identically (as reference types) wherever it is deserialized.
        .unsafeFlags(["-Xcc", "-iapinotes-modules", "-Xcc", "\(here)/generated/apinotes"]),
      ]
    ),
  ],
  cxxLanguageStandard: .cxx20
)

struct Sources {
  var swift: [String]
  var objc: [String]
}
