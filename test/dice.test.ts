import assert from 'node:assert/strict'
import { test } from 'node:test'
import { drawsFor } from '../src/model/dice.ts'

test('draws spread evenly between 0 and 1', () => {
  const roll = drawsFor(3)
  const tenths = new Array<number>(10).fill(0)
  for (let item = 0; item < 20_000; item += 1) {
    const value = roll('theft', item)
    assert.ok(value >= 0 && value < 1)
    tenths[Math.floor(value * 10)]! += 1
  }
  for (const count of tenths) assert.ok(Math.abs(count - 2000) < 200, `a tenth holds ${count} of 20000`)
})

test('neighboring seeds, items and draws do not move together', () => {
  const pairs: [(item: number) => number, (item: number) => number][] = [
    [(item) => drawsFor(1)('theft', item), (item) => drawsFor(2)('theft', item)],
    [(item) => drawsFor(1)('theft', item), (item) => drawsFor(1)('theft', item + 1)],
    [(item) => drawsFor(1)('theft', item), (item) => drawsFor(1)('installPhase', item)],
  ]
  for (const [left, right] of pairs) {
    let sum = 0
    for (let item = 0; item < 20_000; item += 1) sum += (left(item) - 0.5) * (right(item) - 0.5)
    // For independent draws the correlation has a standard error of 0.007.
    assert.ok(Math.abs((sum / 20_000) * 12) < 0.035)
  }
})
