package com.margelo.nitro.nitroexpo

import android.util.Log
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import com.facebook.react.bridge.ReactApplicationContext
import com.margelo.nitroui.runtime.NitroActivity
import com.margelo.nitroui.runtime.NitroActivityInitializer
import io.github.expo.modules.v2.async.AsyncContext
import io.github.expo.modules.v2.discoveredExpoModules
import io.github.expo.modules.v2.jsi.AttachedRuntime
import io.github.expo.modules.v2.react.ExpoModulesV2React
import io.github.expo.modules.v2.react.ReactExpoContext
import java.util.concurrent.ConcurrentHashMap

/**
 * Android host: attaches Expo Modules v2 to NitroUI's Hermes runtime.
 *
 * Expo's React Native path (expo-modules-core ExpoModulesV2Host.install) does
 * `ExpoModulesV2React.ensureLoaded()`, `ReactRuntime.attach(reactContext, ...)` and
 * `moduleRegistry.register(module)`. NitroUI has no ReactContext, so this uses the public
 * runtime-agnostic entry point `AttachedRuntime(runtimePointer, AsyncContext(scheduler), ...)`
 * instead, with a scheduler that posts to Nitro's Dispatcher (NitroJSScheduler).
 *
 * Registered as a NitroUI activity initializer (package.json `nitroUI.android.activityInitializer`)
 * so it knows the Activity before JavaScript starts.
 */
object NitroExpoHost : NitroActivityInitializer {
  private const val TAG = "nitro-expo"

  @Volatile
  private var reactContext: ReactApplicationContext? = null
  // One AttachedRuntime per live JS runtime, keyed by its jsi::Runtime address. A runtime is
  // removed and closed by detach(), which ExpoHostAndroid.cpp calls while that runtime is torn down.
  // Concurrent: detach() can run on the thread that destroys the runtime, not on the main thread.
  private val runtimes = ConcurrentHashMap<Long, AttachedRuntime>()

  override fun onCreate(activity: NitroActivity) {
    val context = reactContext ?: ReactApplicationContext(activity).also { reactContext = it }
    context.setCurrentActivity(activity)
    activity.lifecycle.addObserver(LifecycleEventObserver { _, event ->
      when (event) {
        Lifecycle.Event.ON_RESUME -> context.onHostResume(activity)
        Lifecycle.Event.ON_PAUSE -> context.onHostPause()
        Lifecycle.Event.ON_DESTROY -> context.onHostDestroy(activity)
        else -> Unit
      }
    })
  }

  /** Called from C++ (ExpoHostAndroid.cpp) on the JS thread, i.e. the main Looper. */
  @JvmStatic
  fun install(runtimePointer: Long, schedulerHandle: Long): Boolean {
    val context = reactContext
    if (context == null) {
      Log.e(TAG, "No NitroActivity yet: is NitroExpoHost listed as an activity initializer?")
      return false
    }
    val start = System.nanoTime()
    ExpoModulesV2React.ensureLoaded() // Kolibri.load("expo-modules-v2")
    val attached = AttachedRuntime(
      runtimePointer,
      AsyncContext(NitroJSScheduler(schedulerHandle)),
      "hermes",
      AttachedRuntime.DEFAULT_GLOBAL_NAME, // globalThis.expo
      ReactExpoContext(context),
    )
    // Expanded at compile time by the Expo Modules v2 compiler plugin to every @ExpoModule class
    // compiled into this library (same as expo's ExpoModulesV2ModuleList).
    val moduleClasses = discoveredExpoModules()
    for (moduleClass in moduleClasses) {
      attached.moduleRegistry.register(moduleClass.getDeclaredConstructor().newInstance())
    }
    runtimes[runtimePointer] = attached
    val elapsedMs = (System.nanoTime() - start) / 1e6
    Log.i(TAG, "Expo Modules v2 attached to NitroUI's runtime in ${"%.3f".format(elapsedMs)} ms with ${moduleClasses.size} modules")
    return true
  }

  /**
   * Called from C++ while NitroUI destroys the JS runtime (a reload, or the app going away), before
   * the runtime frees its values. Observed on a thread other than the main one, while the JS thread
   * waits for the teardown. Closing here mirrors what expo-modules-core does
   * on iOS from its `global.expo` native state. Without it, kolibri's Cleaner would free the
   * AttachedRuntime later on another thread, after the jsi::Runtime it points to is gone.
   */
  @JvmStatic
  fun detach(runtimePointer: Long) {
    val attached = runtimes.remove(runtimePointer) ?: return
    attached.close()
    Log.i(TAG, "Expo Modules v2 detached from a destroyed runtime")
  }
}
