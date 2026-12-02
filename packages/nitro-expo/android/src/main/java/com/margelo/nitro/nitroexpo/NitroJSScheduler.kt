package com.margelo.nitro.nitroexpo

import android.os.Looper
import io.github.expo.modules.v2.async.JSScheduler

/**
 * Expo Modules v2's JS-thread scheduler for NitroUI, the counterpart of expo's ReactJSScheduler
 * (which posts to React Native's JS queue thread and drains microtasks).
 *
 * NitroUI runs JavaScript on the main Looper. `post` goes through Nitro's Dispatcher::runAsync
 * (ExpoHostAndroid.cpp), which enters the runtime the way NitroUI expects: it queues while the
 * host is inactive, reports errors to Nitro's global handler and drains microtasks afterwards.
 */
internal class NitroJSScheduler(private val handle: Long) : JSScheduler {
  override val isOnJSThread: Boolean
    get() = Looper.myLooper() == Looper.getMainLooper()

  override fun post(job: Runnable) = nativePost(handle, job)

  private external fun nativePost(handle: Long, job: Runnable)
}
