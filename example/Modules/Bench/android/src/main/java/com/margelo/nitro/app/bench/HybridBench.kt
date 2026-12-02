package com.margelo.nitro.app.bench

import com.margelo.nitro.core.Promise

/** Benchmark target: every member does no work, so timings measure the call path only. */
class HybridBench : HybridBenchSpec() {
  override fun noop() {}

  override fun add(a: Double, b: Double): Double = a + b

  override fun noopAsync(): Promise<Unit> = Promise.resolved(Unit)

  // Runs on Dispatchers.Default, then settles back on the JS thread.
  override fun noopAsyncHop(): Promise<Unit> = Promise.async {}

  companion object : HybridBenchSpec.Companion {
    override fun constructor() = HybridBench()
  }
}
