import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/Bench'

/**
 * Same surface as the `expo-bench` Expo module (bench/expo-bench), so both call paths can be timed
 * against identical native work: nothing.
 */
@iOS({ language: 'swift', implementation: { className: 'HybridBench' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridBench' } })
export declare class Bench extends HybridObject {
  public constructor()
  /** Synchronous call, no argument, no result. */
  noop(): void
  /** Synchronous call with two numbers in and one out. */
  add(a: number, b: number): number
  /** Promise settled before returning: no thread hop. */
  noopAsync(): Promise<void>
  /** Promise settled on a background thread: one hop out and one back to JS. */
  noopAsyncHop(): Promise<void>
}
