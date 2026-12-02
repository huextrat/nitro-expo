#pragma once
// Same definition as React Native's ReactCommon/RuntimeExecutor.h (a type alias).
#include <functional>
#include <jsi/jsi.h>
namespace facebook::react {
using RuntimeExecutor = std::function<void(std::function<void(jsi::Runtime &runtime)> &&callback)>;
} // namespace facebook::react
