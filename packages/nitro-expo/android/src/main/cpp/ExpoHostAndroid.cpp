// Android implementation of ExpoHostPlatform.h: hands NitroUI's jsi::Runtime and Dispatcher to the
// Kotlin host (NitroExpoHost.kt), which attaches Expo Modules v2's runtime to it.
#include "ExpoHostPlatform.h"
#include "SchedulerHandle.hpp"

#include <android/log.h>
#include <fbjni/fbjni.h>
#include <jni.h>
#include <jsi/jsi.h>
#include <memory>
#include <string>

using namespace facebook;
using margelo::nitro::nitroexpo::SchedulerHandle;

namespace {

constexpr const char* kTag = "nitro-expo";
constexpr const char* kHostClass = "com/margelo/nitro/nitroexpo/NitroExpoHost";

// A java.lang.Runnable kept alive until Nitro's Dispatcher runs or drops the task.
struct JobRef {
  jobject job;
  explicit JobRef(JNIEnv* env, jobject local) : job(env->NewGlobalRef(local)) {}
  ~JobRef() { jni::Environment::current()->DeleteGlobalRef(job); }
  JobRef(const JobRef&) = delete;
  JobRef& operator=(const JobRef&) = delete;
};

// Lives on the runtime's heap (a native state on `global.__nitroExpo`): Hermes destroys it while it
// tears the runtime down, on the JS thread, before freeing the runtime's values. That is the moment
// to close Expo's AttachedRuntime, as expo-modules-core does on iOS (AppContext.swift, NativeState).
struct RuntimeLifetime : facebook::jsi::NativeState {
  // Resolved on the JS thread at install time: the destructor may run on a Hermes finalizer
  // thread, whose class loader cannot find app classes.
  jni::global_ref<jni::JClass> host;
  jlong runtimePointer;
  RuntimeLifetime(jni::alias_ref<jni::JClass> hostClass, jlong pointer)
      : host(jni::make_global(hostClass)), runtimePointer(pointer) {}
  ~RuntimeLifetime() override {
    jni::ThreadScope attach; // attaches the current thread to the JVM if it is not already
    try {
      auto detach = host->getStaticMethod<void(jlong)>("detach");
      detach(host, runtimePointer);
    } catch (const std::exception& error) {
      __android_log_print(ANDROID_LOG_ERROR, kTag, "detach failed: %s", error.what());
    }
  }
};

// Comma-separated JS names of the Expo modules, read from `expo.modules` at install time.
std::string& moduleNamesStorage() {
  static std::string names;
  return names;
}

} // namespace

extern "C" bool nitroExpoInstall(void* jsiRuntime, void* schedulerHandle, const void* /* dispatchFn: iOS only */) {
  try {
    auto host = jni::findClassStatic(kHostClass);
    auto install = host->getStaticMethod<jboolean(jlong, jlong)>("install");
    auto pointer = reinterpret_cast<jlong>(jsiRuntime);
    bool installed = install(host, pointer, reinterpret_cast<jlong>(schedulerHandle));
    if (installed) {
      auto& runtime = *static_cast<facebook::jsi::Runtime*>(jsiRuntime);
      facebook::jsi::Object lifetime(runtime);
      lifetime.setNativeState(runtime, std::make_shared<RuntimeLifetime>(host, pointer));
      runtime.global().setProperty(runtime, "__nitroExpo", std::move(lifetime));
      // The JS names, as `expo.modules` exposes them: Kotlin class names may be obfuscated by R8.
      auto modules = runtime.global().getPropertyAsObject(runtime, "expo").getPropertyAsObject(runtime, "modules");
      auto names = modules.getPropertyNames(runtime);
      std::string joined;
      for (size_t i = 0; i < names.size(runtime); ++i) {
        if (!joined.empty()) joined += ",";
        joined += names.getValueAtIndex(runtime, i).asString(runtime).utf8(runtime);
      }
      moduleNamesStorage() = joined;
    }
    return installed;
  } catch (const std::exception& error) {
    __android_log_print(ANDROID_LOG_ERROR, kTag, "install failed: %s", error.what());
    return false;
  }
}

extern "C" const char* nitroExpoModuleNames(void) {
  return moduleNamesStorage().c_str();
}

// NitroJSScheduler.nativePost(handle, job): Expo Modules v2 settles promises and delivers events
// through this. Nitro's runAsync posts to the main Looper, enters the runtime, reports errors and
// drains microtasks (AndroidDispatcher::runAsync / leaveJS).
extern "C" JNIEXPORT void JNICALL
Java_com_margelo_nitro_nitroexpo_NitroJSScheduler_nativePost(JNIEnv* env, jobject /* this */, jlong handle, jobject job) {
  auto* scheduler = reinterpret_cast<SchedulerHandle*>(handle);
  auto dispatcher = scheduler->dispatcher.lock();
  if (dispatcher == nullptr) {
    return; // Runtime gone: drop the job, as React Native's queue does after teardown.
  }
  auto ref = std::make_shared<JobRef>(env, job);
  dispatcher->runAsync([ref]() {
    JNIEnv* current = jni::Environment::current();
    jclass runnable = current->GetObjectClass(ref->job);
    jmethodID run = current->GetMethodID(runnable, "run", "()V");
    current->DeleteLocalRef(runnable);
    current->CallVoidMethod(ref->job, run);
    // Rethrows a pending Java exception as a C++ one, which Nitro's Dispatcher reports.
    jni::throwPendingJniExceptionAsCppException();
  });
}
