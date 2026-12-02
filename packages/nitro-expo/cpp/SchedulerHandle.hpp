#pragma once

#include <NitroModules/Dispatcher.hpp>
#include <memory>

namespace margelo::nitro::nitroexpo {

// What Expo's scheduler hook receives as its opaque handle (iOS: the `nativeScheduler` pointer of
// expo-modules-jsi's ScheduleFn; Android: NitroJSScheduler's `handle`). It must stay valid for the
// whole process and drop tasks it can no longer run, so it holds a weak_ptr to Nitro's Dispatcher,
// which NitroUI invalidates on reload.
struct SchedulerHandle {
  std::weak_ptr<Dispatcher> dispatcher;
};

} // namespace margelo::nitro::nitroexpo
