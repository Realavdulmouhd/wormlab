import { ASSUMPTIONS, type Assumptions } from './assumptions.ts'
import { drawsFor } from './dice.ts'
import type { Graph } from './graph.ts'
import { type Defense, NO_DEFENSES, type Outbreak, runOutbreak } from './outbreak.ts'

/** What the page runs. It's quick, but the middle result still moves by chance. */
export const REPEAT_RUNS = 200

export interface Spread {
  median: number
  /** One run in twenty ends below this. */
  low: number
  /** One run in twenty ends above this. */
  high: number
  mean: number
}

export function countReached(outbreak: Outbreak): number {
  let count = 0
  for (const event of outbreak.events) {
    if (event.kind === 'account') continue
    // A package can be both installed into and republished. Only its first event counts.
    const other = event.kind === 'published' ? outbreak.installedAt : outbreak.publishedAt
    if (other[event.package]! > event.minute || (other[event.package] === event.minute && event.kind === 'published')) count += 1
  }
  return count
}

export function countAccounts(outbreak: Outbreak): number {
  return outbreak.accountTakenAt.reduce((count, minute) => count + (minute === Infinity ? 0 : 1), 0)
}

/** Packages reached in one run for each seed from 1 up to `runs`. */
export function reachBySeed(
  graph: Graph,
  start: number,
  defenses: ReadonlySet<Defense>,
  rules: Assumptions = ASSUMPTIONS,
  runs = REPEAT_RUNS,
): number[] {
  return Array.from({ length: runs }, (_, index) =>
    countReached(runOutbreak(graph, start, defenses, drawsFor(index + 1), rules)),
  )
}

/** The first seed that ends at the middle result, for showing one run that isn't an extreme. */
export function typicalSeed(graph: Graph, start: number): number {
  const counts = reachBySeed(graph, start, NO_DEFENSES)
  return counts.indexOf(summarize(counts).median) + 1
}

export function summarize(counts: number[]): Spread {
  const sorted = counts.toSorted((a, b) => a - b)
  const at = (share: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))]!
  return {
    median: at(0.5),
    low: at(0.05),
    high: sorted[sorted.length - 1 - Math.floor(sorted.length * 0.05)]!,
    mean: counts.reduce((sum, count) => sum + count, 0) / counts.length,
  }
}
