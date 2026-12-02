// swift-tools-version: 6.2
//
// expo-modules-jsi, built from its unchanged upstream sources against NitroUI's Hermes:
//
//   jsi                  re-exports NitroUI's HermesJSI under the module name Expo imports
//   ExpoModulesJSI-Cxx   upstream expo-modules-jsi C++ (JSI only)
//   ExpoModulesJSI       upstream expo-modules-jsi Swift (Swift 6, C++ interop)
//
// A package of its own, as upstream, rather than more targets of ExpoModulesCoreHeaders: Swift scopes
// `package` declarations and `@retroactive` conformances by package, and expo-modules-core (from 58.2)
// declares `@retroactive` conformances to protocols of this module, which Swift rejects within one
// package.
//
// GENERATED from Package.template.swift by scripts/link.ts, which links `upstream/expo-modules-jsi`.
// Relative package paths resolve from `<app>/.nitro/native/app-nitroexpo/expo/ExpoModulesJSI`, where
// `../../../nitro-hermes` is NitroUI's own Hermes package.
import PackageDescription

let here = Context.packageDirectory
let jsiRoot = "upstream/expo-modules-jsi/apple/Sources"
// The API notes are generated next to the core package, which also reads them (see scripts/link.ts).
let apinotes = "\(here)/../ExpoModulesCoreHeaders/generated/apinotes"

let package = Package(
  name: "ExpoModulesJSI",
  platforms: [.iOS("16.4"), .macOS("13.4")],
  products: [
    .library(name: "ExpoModulesJSI", targets: ["ExpoModulesJSI"]),
    .library(name: "jsi", targets: ["jsi"]),
  ],
  dependencies: [
    .package(path: "../../../nitro-hermes"),
  ],
  targets: [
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
          "-Xcc", "-iapinotes-modules", "-Xcc", apinotes,
          "-Xcc", "-I\(here)/shims/jsi/include",
          // WORKAROUND (docs/ARCHITECTURE.md): JavaScriptActor.checkIsolated() asserts
          // that the JS thread is React Native's "com.facebook.react.runtime.JavaScript" thread
          // (Runtime/JavaScriptActor.swift). NitroUI runs JS on the main thread, so every Debug
          // dynamic isolation check traps. Release builds of Expo compile the assert out; do the
          // same here for this module only. Remove once the host can supply the check.
          "-assert-config", "Release",
        ]),
      ]
    ),
  ],
  cxxLanguageStandard: .cxx20
)
