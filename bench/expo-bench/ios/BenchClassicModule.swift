import ExpoModulesCore

/// Benchmark target written with the classic `ModuleDefinition` DSL (the style of expo-clipboard).
public class BenchClassicModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ExpoBenchClassic")

    Function("noop") {}

    Function("add") { (a: Double, b: Double) -> Double in
      a + b
    }

    // The DSL's default for async functions: the module's own serial queue.
    AsyncFunction("noopAsync") {}

    AsyncFunction("noopAsyncHop") {}.runOnQueue(.global())
  }
}
