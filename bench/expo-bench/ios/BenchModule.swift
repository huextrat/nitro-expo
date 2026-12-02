import ExpoModulesCore

/// Benchmark target written with the `@ExpoModule` macros (the style of expo-haptics). Every member does
/// no work, so timings measure Expo's call path only.
@ExpoModule("ExpoBench")
public class BenchModule: Module {
  @JS
  func noop() {}

  @JS
  func add(a: Double, b: Double) -> Double {
    return a + b
  }

  /// Isolated to the JS thread, like the macro's default for async members: no thread hop.
  @JS
  func noopAsync() async {}

  /// Nonisolated: runs on Swift's cooperative pool, then settles back on the JS thread.
  @JS(.concurrent)
  func noopAsyncHop() async {}
}
