import assert from 'node:assert/strict'
import { test } from 'node:test'
import { encodeGraph } from '../scripts/encode-graph.ts'
import { ASSUMPTIONS } from '../src/model/assumptions.ts'
import type { Roll } from '../src/model/dice.ts'
import { decodeGraph } from '../src/model/graph.ts'
import { NO_DEFENSES, runOutbreak } from '../src/model/outbreak.ts'
import { countAccounts, countReached, reachBySeed, summarize, typicalSeed } from '../src/model/repeat.ts'
import { tenPackages } from './fixtures/ten-packages.ts'

test('gives the middle result and the span that holds nine runs in ten', () => {
  const counts = Array.from({ length: 200 }, (_, index) => 200 - index)
  assert.deepEqual(summarize(counts), { median: 101, low: 11, high: 190, mean: 100.5 })
})

test('one run is its own middle and range', () => {
  assert.deepEqual(summarize([4]), { median: 4, low: 4, high: 4, mean: 4 })
})

test('the typical seed reaches as many packages as the middle run', () => {
  const graph = decodeGraph(encodeGraph(tenPackages, '2026-12-24'))
  const counts = reachBySeed(graph, 0, NO_DEFENSES)
  assert.equal(counts[typicalSeed(graph, 0) - 1], summarize(counts).median)
})

test('more runs keep the earlier ones and add to them', () => {
  const graph = decodeGraph(encodeGraph(tenPackages, '2026-12-24'))
  const more = reachBySeed(graph, 0, NO_DEFENSES, ASSUMPTIONS, 300)
  assert.equal(more.length, 300)
  assert.deepEqual(more.slice(0, 200), reachBySeed(graph, 0, NO_DEFENSES))
})

/**
 * ann owns first and second, and second depends on first. The run starts at first in
 * minute 0, ann's account publishes second in minute 1, and third's project only installs.
 */
function shortRun(secondInstallsAt: number) {
  const pkg = { version: '1.0.0', installScript: false, trustedPublisher: false }
  const graph = decodeGraph(
    encodeGraph(
      [
        { ...pkg, name: 'first', dependencies: {}, maintainers: ['ann'] },
        { ...pkg, name: 'second', dependencies: { first: '^1.0.0' }, maintainers: ['ann'] },
        { ...pkg, name: 'third', dependencies: { first: '^1.0.0' }, maintainers: ['bob'] },
        { ...pkg, name: 'alone', dependencies: {}, maintainers: ['cat'] },
      ],
      '2026-12-24',
    ),
  )
  const roll: Roll = (draw, item) => {
    if (draw === 'installPhase') return (item === 1 ? secondInstallsAt : 2) / 4
    return 0.9
  }
  const outbreak = runOutbreak(graph, 0, NO_DEFENSES, roll, { ...ASSUMPTIONS, windowMinutes: 3, installEveryMinutes: 4 })
  return { outbreak, minutes: [outbreak.installedAt[1], outbreak.publishedAt[1]] }
}

for (const [order, installMinute] of [
  ['installed first', 0],
  ['installed and republished in the same minute', 1],
  ['republished first', 2],
] as const) {
  test(`a package ${order} counts once among the packages reached`, () => {
    const { outbreak, minutes } = shortRun(installMinute)
    assert.deepEqual(minutes, [installMinute, 1])
    assert.equal(outbreak.events.length, 5)
    assert.equal(countReached(outbreak), 3)
    assert.equal(countAccounts(outbreak), 1)
  })
}
