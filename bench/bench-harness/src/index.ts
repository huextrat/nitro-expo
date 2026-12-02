// Call-overhead benchmark shared, unchanged, by every app under test (NitroUI + nitro-expo, Expo on
// React Native). It only needs `performance.now()` and Promises, so the JS side of the measurement is
// identical everywhere; only the native call path under test changes.

export type BenchSurface = {
  noop(): void
  add(a: number, b: number): number
  noopAsync(): Promise<void>
  /** Optional: the JS baseline has no equivalent (host timers differ: RN aligns setTimeout(0) to frames). */
  noopAsyncHop?(): Promise<void>
}

export type BenchTarget = {
  /** Label in the results, e.g. "nitro" or "expo-macros". */
  name: string
  /** Creates or looks up the native object; its first call is timed as "first access". */
  create: () => BenchSurface | null
}

export type BenchOptions = {
  /** Monotonic clock in milliseconds. Defaults to `performance.now()`, which not every host defines. */
  now?: () => number
  syncIterations: number
  asyncIterations: number
  /** Timed rounds per measurement; the median is reported. One untimed warm-up round runs first. */
  rounds: number
}

export type BenchRow = {
  target: string
  op: 'firstAccess' | 'noop' | 'add' | 'noopAsync' | 'noopAsyncHop'
  /** Median time per call, in nanoseconds (firstAccess: one call). */
  medianNs: number
  minNs: number
  maxNs: number
  iterations: number
}

export const defaultOptions: BenchOptions = { syncIterations: 200_000, asyncIterations: 5_000, rounds: 7 }

/**
 * Android uses fewer async iterations: nitro-core's Kotlin Promise keeps a JNI global reference per
 * settled promise until the promise is destroyed (JPromise.hpp), and 2 × 8 rounds × 5 000 promises
 * overflow ART's global reference table (51 200). Both Android apps use the same value.
 */
export function optionsFor(platform: string): BenchOptions {
  return platform === 'android' ? { ...defaultOptions, asyncIterations: 2_000 } : defaultOptions
}

let now: () => number = () => performance.now()

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

function summarize(target: string, op: BenchRow['op'], perCallNs: number[], iterations: number): BenchRow {
  return {
    target,
    op,
    medianNs: Math.round(median(perCallNs)),
    minNs: Math.round(Math.min(...perCallNs)),
    maxNs: Math.round(Math.max(...perCallNs)),
    iterations,
  }
}

// Lets the host's event loop run between rounds (timers, rendering, pending native work).
const yieldToHost = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

/** Pure-JS object with the same surface: the floor every native path is compared with. */
export const jsBaseline: BenchTarget = {
  name: 'js-baseline',
  create: () => ({
    noop() {},
    add(a: number, b: number) {
      return a + b
    },
    noopAsync() {
      return Promise.resolve()
    },
  }),
}

async function timeSync(surface: BenchSurface, op: 'noop' | 'add', options: BenchOptions): Promise<number[]> {
  const n = options.syncIterations
  const samples: number[] = []
  let sink = 0
  for (let round = 0; round <= options.rounds; round++) {
    const start = now()
    if (op === 'noop') {
      for (let i = 0; i < n; i++) surface.noop()
    } else {
      for (let i = 0; i < n; i++) sink += surface.add(i, 1)
    }
    const elapsed = now() - start
    if (round > 0) samples.push((elapsed * 1e6) / n)
    await yieldToHost()
  }
  if (sink === -1) console.log(sink) // keeps `add` results observable
  return samples
}

async function timeAsync(surface: BenchSurface, op: 'noopAsync' | 'noopAsyncHop', options: BenchOptions): Promise<number[]> {
  const n = options.asyncIterations
  const samples: number[] = []
  for (let round = 0; round <= options.rounds; round++) {
    const start = now()
    // Sequential awaits: each iteration is one full round trip (call, settle, resume).
    for (let i = 0; i < n; i++) await surface[op]!()
    const elapsed = now() - start
    if (round > 0) samples.push((elapsed * 1e6) / n)
    await yieldToHost()
  }
  return samples
}

export async function runBenchmarks(
  targets: BenchTarget[],
  log: (line: string) => void,
  options: BenchOptions = defaultOptions,
): Promise<BenchRow[]> {
  if (options.now) now = options.now
  const rows: BenchRow[] = []
  for (const target of targets) {
    const start = now()
    const surface = target.create()
    const firstAccessNs = (now() - start) * 1e6
    if (surface == null) {
      log(`[bench] ${target.name}: not available, skipped`)
      continue
    }
    rows.push(summarize(target.name, 'firstAccess', [firstAccessNs], 1))
    for (const op of ['noop', 'add'] as const) {
      rows.push(summarize(target.name, op, await timeSync(surface, op, options), options.syncIterations))
    }
    for (const op of ['noopAsync', 'noopAsyncHop'] as const) {
      if (surface[op] == null) continue
      rows.push(summarize(target.name, op, await timeAsync(surface, op, options), options.asyncIterations))
    }
    for (const row of rows.filter((r) => r.target === target.name)) {
      log(`[bench] ${row.target.padEnd(14)} ${row.op.padEnd(13)} median ${String(row.medianNs).padStart(9)} ns  (min ${row.minNs}, max ${row.maxNs}, n=${row.iterations})`)
    }
  }
  return rows
}
