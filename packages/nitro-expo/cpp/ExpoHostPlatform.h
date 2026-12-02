#pragma once
#include <stdbool.h>

// Implemented per platform (iOS: ios/ExpoHost.swift via @_cdecl; Android: android/src/main/cpp/ExpoHostAndroid.cpp).
#ifdef __cplusplus
extern "C" {
#endif
/// Creates Expo's AppContext on the given jsi::Runtime and installs `globalThis.expo`.
bool nitroExpoInstall(void* jsiRuntime, void* schedulerHandle, const void* dispatchFn);
/// Comma-separated JS names of the registered Expo modules. Static storage.
const char* nitroExpoModuleNames(void);
#ifdef __cplusplus
}
#endif
