package expo.modules.bench

import io.github.expo.modules.v2.ExpoModule
import io.github.expo.modules.v2.JS
import io.github.expo.modules.v2.Module
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Benchmark target on Expo Modules v2 (the style of expo-haptics). Every member does no work. */
@ExpoModule("ExpoBench")
class BenchModule : Module() {
  @JS
  fun noop() {}

  @JS
  fun add(a: Double, b: Double): Double = a + b

  /** Returns without suspending, so the promise settles inline: no thread hop. */
  @JS
  suspend fun noopAsync() {}

  /** Hops to Dispatchers.Default, then settles back on the JS thread. */
  @JS
  suspend fun noopAsyncHop() {
    withContext(Dispatchers.Default) {}
  }
}
