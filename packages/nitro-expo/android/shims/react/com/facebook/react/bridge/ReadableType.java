// nitro-expo stand-in for React Native's ReadableType (same constants). Named in signatures of
// expo-modules-core's CodedException.kt (compiled unchanged, see android/core-sources.json).
package com.facebook.react.bridge;

public enum ReadableType {
  Null,
  Boolean,
  Number,
  String,
  Map,
  Array,
}
