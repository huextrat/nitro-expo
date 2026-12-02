#pragma once
// expo-modules-jsi selects its JSI API level from React Native's version
// (ExpoModulesJSI-Cxx/include/IRuntimeCompat.h): without React Native it assumes a JSI that
// predates `jsi::IRuntime` (RN < 0.86). NitroUI 0.2.0 vendors Hermes 260318099 (static_h), the
// same branch as React Native 0.89's Hermes, whose jsi.h has `IRuntime`. Declare that level.
// Upstream suggestion: feature-detect on JSI itself (e.g. JSI_VERSION) instead of RN's version.
#define REACT_NATIVE_VERSION_MAJOR 0
#define REACT_NATIVE_VERSION_MINOR 89
#define REACT_NATIVE_VERSION_PATCH 0
