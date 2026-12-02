// nitro-expo stand-in for React Native's LifecycleEventListener (same members).
package com.facebook.react.bridge;

public interface LifecycleEventListener {
  void onHostResume();
  void onHostPause();
  void onHostDestroy();
}
