internal import NitroModules

/// Benchmark target: every member does no work, so timings measure the call path only.
final class HybridBench: HybridBenchSpec {
  func noop() throws {}

  func add(a: Double, b: Double) throws -> Double {
    return a + b
  }

  func noopAsync() throws -> any Promise<Void> {
    return .resolved()
  }

  func noopAsyncHop() throws -> any Promise<Void> {
    // Runs on Swift's cooperative pool, then settles back on the JS thread.
    return .async {}
  }
}
