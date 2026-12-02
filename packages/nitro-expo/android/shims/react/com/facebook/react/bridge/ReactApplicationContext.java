// nitro-expo stand-in for React Native's ReactApplicationContext: the type
// io.github.expo.modules.v2.react.ReactExpoContext wraps (see ReactContext.java).
package com.facebook.react.bridge;

import android.content.Context;

public class ReactApplicationContext extends ReactContext {
  public ReactApplicationContext(Context context) {
    super(context.getApplicationContext());
  }
}
