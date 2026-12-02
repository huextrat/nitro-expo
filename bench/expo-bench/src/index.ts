import { requireNativeModule, requireOptionalNativeModule } from 'expo-modules-core'

/** Same surface on every benchmark target (see bench/bench-harness). */
export type BenchModule = {
  noop(): void
  add(a: number, b: number): number
  noopAsync(): Promise<void>
  noopAsyncHop(): Promise<void>
}

/** iOS `@ExpoModule` macros / Android Expo Modules v2: the path current Expo modules use. */
export function getExpoBench(): BenchModule {
  return requireNativeModule<BenchModule>('ExpoBench')
}

/** iOS only: the classic `ModuleDefinition` DSL (`Function` / `AsyncFunction`). */
export function getExpoBenchClassic(): BenchModule | null {
  return requireOptionalNativeModule<BenchModule>('ExpoBenchClassic')
}
