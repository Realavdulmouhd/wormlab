import assert from 'node:assert/strict'
import { test } from 'node:test'
import { drawsSlowly } from '../src/page/frame-speed.ts'

test('one long frame while the page starts is not a slow device', () => {
  assert.equal(drawsSlowly([900, ...new Array<number>(39).fill(16.7)]), false)
})

test('steady long frames are a slow device', () => {
  assert.equal(drawsSlowly(new Array<number>(40).fill(45)), true)
})
