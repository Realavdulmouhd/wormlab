import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fitCamera, pan, toMap, toScreen, zoomAt } from '../src/page/camera.ts'

const view = { width: 800, height: 600 }
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`)

test('fits the whole map into the free part of the view', () => {
  const camera = fitCamera(view, 10_000, { top: 100, right: 20, bottom: 80, left: 20 })
  const topLeft = toScreen(camera, 0, 0)
  const bottomRight = toScreen(camera, 10_000, 10_000)
  close(topLeft.y, 100)
  close(bottomRight.y, 520)
  close(topLeft.x + bottomRight.x, 800)
})

test('zooming keeps the point under the pointer where it is', () => {
  const camera = fitCamera(view, 10_000, { top: 0, right: 0, bottom: 0, left: 0 })
  const before = toMap(camera, 300, 200)
  const after = toMap(zoomAt(camera, 300, 200, 3), 300, 200)
  close(before.x, after.x)
  close(before.y, after.y)
})

test('zoom stops at both ends', () => {
  const camera = fitCamera(view, 10_000, { top: 0, right: 0, bottom: 0, left: 0 })
  close(zoomAt(camera, 0, 0, 1e9).scale, camera.fitScale * 40)
  close(zoomAt(camera, 0, 0, 1e-9).scale, camera.fitScale * 0.6)
})

test('panning moves the map with the pointer', () => {
  const camera = fitCamera(view, 10_000, { top: 0, right: 0, bottom: 0, left: 0 })
  const before = toScreen(camera, 500, 500)
  const after = toScreen(pan(camera, 12, -7), 500, 500)
  close(after.x - before.x, 12)
  close(after.y - before.y, -7)
})
