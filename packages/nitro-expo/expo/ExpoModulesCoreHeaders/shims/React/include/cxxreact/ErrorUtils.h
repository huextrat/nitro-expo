#pragma once
// expo-modules-core/common/cpp/EventEmitter.cpp reports listener errors through React Native's
// handleJSError, which forwards them to the JS `ErrorUtils` global. NitroUI has no ErrorUtils, so
// the error is written to the console of the same runtime instead (never swallowed silently).
#include <jsi/jsi.h>
namespace facebook::react {
inline void handleJSError(jsi::Runtime &runtime, const jsi::JSError &error, bool isFatal) {
  try {
    auto console = runtime.global().getPropertyAsObject(runtime, "console");
    console.getPropertyAsFunction(runtime, "error")
        .call(runtime, jsi::String::createFromUtf8(runtime, std::string(isFatal ? "[fatal] " : "") + error.getMessage() + "\n" + error.getStack()));
  } catch (...) {
  }
}
} // namespace facebook::react
