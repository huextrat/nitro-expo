// nitro-expo stand-in for React Native's com.facebook.react.bridge.ReactContext (react-android).
// Expo Modules v2 reaches the Android Context and the current Activity only through
// ReactExpoContext.getReactContext() (expo-modules-v2-react ReactContextExtensions.kt), so this
// class keeps React Native's names for the few members Expo code calls, backed by NitroUI's Activity.
// No React Native code or native library is loaded. Do not add members no Expo source uses.
package com.facebook.react.bridge;

import android.app.Activity;
import android.content.Context;
import android.content.ContextWrapper;
import java.lang.ref.WeakReference;
import java.util.concurrent.CopyOnWriteArraySet;

public class ReactContext extends ContextWrapper {
  private final CopyOnWriteArraySet<LifecycleEventListener> lifecycleEventListeners = new CopyOnWriteArraySet<>();
  private volatile WeakReference<Activity> currentActivity = new WeakReference<>(null);

  public ReactContext(Context base) {
    super(base);
  }

  // Used by: expo-modules-v2-react ReactContextExtensionsKt.getCurrentActivity (expo-haptics performHapticsAsync).
  public Activity getCurrentActivity() {
    return currentActivity.get();
  }

  public boolean hasCurrentActivity() {
    return currentActivity.get() != null;
  }

  // Used by: legacy expo-modules-core AppContext and expo-clipboard's v2 ClipboardEventEmitter.
  public void addLifecycleEventListener(LifecycleEventListener listener) {
    lifecycleEventListeners.add(listener);
  }

  public void removeLifecycleEventListener(LifecycleEventListener listener) {
    lifecycleEventListeners.remove(listener);
  }

  // Driven by nitro-expo's NitroActivity observer (NitroExpoHost.kt), like ReactInstanceManager does in RN.
  public void onHostResume(Activity activity) {
    currentActivity = new WeakReference<>(activity);
    for (LifecycleEventListener listener : lifecycleEventListeners) listener.onHostResume();
  }

  public void onHostPause() {
    for (LifecycleEventListener listener : lifecycleEventListeners) listener.onHostPause();
  }

  public void onHostDestroy(Activity activity) {
    if (currentActivity.get() == activity) currentActivity = new WeakReference<>(null);
    for (LifecycleEventListener listener : lifecycleEventListeners) listener.onHostDestroy();
  }

  // Set as soon as NitroActivity is created, before it resumes.
  public void setCurrentActivity(Activity activity) {
    currentActivity = new WeakReference<>(activity);
  }
}
