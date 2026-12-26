import assert from 'node:assert/strict'
import { test } from 'node:test'
import { encodeGraph } from '../scripts/encode-graph.ts'
import { placePackages } from '../scripts/layout.ts'
import { decodeGraph } from '../src/model/graph.ts'
import { tenPackages } from './fixtures/ten-packages.ts'

test('places every package inside the map, the same way each time', () => {
  const graph = decodeGraph(encodeGraph(tenPackages, '2026-12-24'))
  const placed = placePackages(graph)
  assert.equal(placed.x.length, 10)
  for (const value of [...placed.x, ...placed.y]) assert.ok(Number.isInteger(value) && value >= 0 && value <= 10_000)
  assert.deepEqual(placePackages(graph), placed)
})
