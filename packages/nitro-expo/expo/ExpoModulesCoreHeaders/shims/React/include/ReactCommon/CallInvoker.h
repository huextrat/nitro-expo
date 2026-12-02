#pragma once
// Interface only, same shape as React Native's ReactCommon/CallInvoker.h, for
// expo-modules-core/common/cpp/JSI/BridgelessJSCallInvoker.h. No React Native code is involved.
#include <functional>
#include <jsi/jsi.h>
namespace facebook::react {
using CallFunc = std::function<void(jsi::Runtime &)>;
class CallInvoker {
 public:
  virtual void invokeAsync(CallFunc &&func) noexcept = 0;
  virtual void invokeSync(CallFunc &&func) = 0;
  virtual ~CallInvoker() = default;
};
} // namespace facebook::react
