#include "HybridExpoHost.hpp"
#include "ExpoHostPlatform.h"
#include "SchedulerHandle.hpp"
#include <NitroModules/Dispatcher.hpp>
#include <NitroModules/GlobalErrorHandler.hpp>
#include <memory>
#ifdef __APPLE__
#include <Block.h>
#include <mutex>
#include <optional>
#include <vector>
#endif

namespace margelo::nitro::nitroexpo {

namespace {

#ifdef __APPLE__
// Expo's scheduler contract on iOS (expo-modules-jsi RuntimeScheduler.h, ScheduleFn):
//   void (*)(void* nativeScheduler, int priority, void (^callback)())
using ScheduleTaskCallback = void (^)();

// Owns a heap copy of the block until the scheduler runs or drops the task.
struct BlockHolder {
  ScheduleTaskCallback block;
  explicit BlockHolder(ScheduleTaskCallback b) : block(Block_copy(b)) {}
  ~BlockHolder() { Block_release(block); }
};

/**
 * Runs the tasks Expo schedules on the JS thread, in the order Expo schedules them.
 *
 * NitroUI runs JS on the main thread. Going through Dispatcher::runAsync for every task costs a
 * trip through the main queue, which doubled the cost of Expo's async functions compared to React
 * Native (docs/PERFORMANCE.md). So tasks go into one FIFO queue, which is drained:
 *  - by a JS microtask when the task is scheduled from the JS thread (the common case: an async
 *    function called from JS). NitroUI drains microtasks when the current JS entry ends, so the
 *    task runs right after the call that scheduled it, without waiting for the main queue;
 *  - by Dispatcher::runAsync otherwise, and as a safety net in case the task was scheduled on the
 *    main thread outside of any JS entry, where nothing would drain the microtask queue. At most
 *    one such drain is queued at a time.
 */
struct AppleScheduler : SchedulerHandle {
  jsi::Runtime* runtime;
  std::mutex mutex;
  std::vector<std::shared_ptr<BlockHolder>> pending; // guarded by mutex
  bool drainQueued = false;                           // guarded by mutex
  bool microtaskQueued = false;                       // JS thread only
  std::optional<jsi::Function> microtask;             // JS thread only

  AppleScheduler(std::weak_ptr<Dispatcher> dispatcher, jsi::Runtime& runtime)
      : SchedulerHandle{std::move(dispatcher)}, runtime(&runtime) {}

  void runPending() {
    std::vector<std::shared_ptr<BlockHolder>> tasks;
    {
      std::lock_guard lock(mutex);
      tasks.swap(pending);
    }
    for (auto& task : tasks) {
      try {
        task->block();
      } catch (...) {
        GlobalErrorHandler::reportError(ErrorSource::JSCallback, std::current_exception());
      }
    }
  }
};

void dispatchToNitro(void* handle, int /* priority */, ScheduleTaskCallback callback) {
  auto* scheduler = static_cast<AppleScheduler*>(handle);
  auto dispatcher = scheduler->dispatcher.lock();
  if (dispatcher == nullptr) {
    return; // Runtime gone: drop the task, as React Native's handle does.
  }
  bool queueDrain = false;
  {
    std::lock_guard lock(scheduler->mutex);
    scheduler->pending.push_back(std::make_shared<BlockHolder>(callback));
    queueDrain = !scheduler->drainQueued;
    scheduler->drainQueued = true;
  }
  if (dispatcher->isOnDispatcher() && !scheduler->microtaskQueued) {
    jsi::Runtime& runtime = *scheduler->runtime;
    if (!scheduler->microtask.has_value()) {
      scheduler->microtask = jsi::Function::createFromHostFunction(
          runtime, jsi::PropNameID::forAscii(runtime, "nitroExpoRunPending"), 0,
          [scheduler](jsi::Runtime&, const jsi::Value&, const jsi::Value*, size_t) {
            scheduler->microtaskQueued = false;
            scheduler->runPending();
            return jsi::Value::undefined();
          });
    }
    scheduler->microtaskQueued = true;
    runtime.queueMicrotask(*scheduler->microtask);
  }
  if (queueDrain) {
    dispatcher->runAsync([scheduler]() {
      {
        std::lock_guard lock(scheduler->mutex);
        scheduler->drainQueued = false;
      }
      scheduler->runPending();
    });
  }
}
#endif

} // namespace

const std::shared_ptr<const HybridClass>& HybridExpoHost::Class::get() {
  static const auto hybridClass = HybridClass::create<Class>([](HybridClass& clazz) {
    clazz.registerRawHybridMethod("install", 0, &HybridExpoHost::install);
  });
  return hybridClass;
}

jsi::Value HybridExpoHost::install(jsi::Runtime& runtime, const jsi::Value&, const jsi::Value*, size_t) {
#ifdef __APPLE__
  // Process lifetime: Expo keeps the handle for as long as its runtime object lives.
  auto* handle = new AppleScheduler(Dispatcher::getRuntimeGlobalDispatcher(runtime), runtime);
  const void* dispatch = reinterpret_cast<const void*>(&dispatchToNitro);
#else
  auto* handle = new SchedulerHandle{Dispatcher::getRuntimeGlobalDispatcher(runtime)}; // process lifetime
  const void* dispatch = nullptr; // Android: Kotlin's NitroJSScheduler posts through the handle (ExpoHostAndroid.cpp)
#endif
  bool ok = nitroExpoInstall(&runtime, handle, dispatch);
  return jsi::Value(ok);
}

std::vector<std::string> HybridExpoHost::getModuleNames() {
  std::vector<std::string> names;
  std::string joined = nitroExpoModuleNames();
  size_t start = 0;
  while (start < joined.size()) {
    size_t end = joined.find(',', start);
    if (end == std::string::npos) end = joined.size();
    names.push_back(joined.substr(start, end - start));
    start = end + 1;
  }
  return names;
}

} // namespace margelo::nitro::nitroexpo
