#pragma once

#include <NitroExpo/HybridExpoHostSpec.hpp>
#include <jsi/jsi.h>
#include <string>
#include <vector>

namespace margelo::nitro::nitroexpo {

using namespace facebook;

/**
 * Bridges NitroUI's runtime to Expo's AppContext.
 *
 * `install()` is a raw JSI method: it reads the `jsi::Runtime` and Nitro's runtime Dispatcher and
 * hands both to the platform host (Swift `EXAppContext.setRuntime(_:scheduler:dispatch:)` on iOS),
 * which installs `globalThis.expo` exactly as React Native's ExpoReactNativeFactory would.
 */
class HybridExpoHost : public HybridExpoHostSpec {
public:
  HybridExpoHost() = default;

  std::vector<std::string> getModuleNames() override;

  // Extends the generated class with the raw `install` method (it needs the jsi::Runtime).
  struct Class {
    using Base = HybridExpoHostSpec::Class;
    static constexpr const char* name = "ExpoHostImpl";
    static const std::shared_ptr<const HybridClass>& get();
  };

protected:
  const std::shared_ptr<const HybridClass>& getHybridClass() override {
    return Class::get();
  }

private:
  jsi::Value install(jsi::Runtime& runtime, const jsi::Value& thisValue, const jsi::Value* args, size_t count);
};

} // namespace margelo::nitro::nitroexpo
