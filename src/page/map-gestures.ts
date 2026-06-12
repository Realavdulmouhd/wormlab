import { type Camera, pan, zoomAt } from './camera.ts'

const CLICK_SLACK = 5
const KEY_PAN = 60
const KEY_ZOOM = 1.4

interface GestureTarget {
  camera(): Camera
  move(camera: Camera): void
  fit(): void
  click(x: number, y: number): void
}

export function listenForGestures(canvas: HTMLCanvasElement, target: GestureTarget): void {
  const fingers = new Map<number, { x: number; y: number }>()
  let travelled = 0

  const spot = (event: PointerEvent | WheelEvent) => {
    const box = canvas.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return
    if (fingers.size === 0) travelled = 0
    fingers.set(event.pointerId, spot(event))
    canvas.setPointerCapture(event.pointerId)
  })

  canvas.addEventListener('pointermove', (event) => {
    const from = fingers.get(event.pointerId)
    if (from === undefined) return
    const to = spot(event)
    const other = [...fingers].find(([id]) => id !== event.pointerId)?.[1]
    travelled += Math.hypot(to.x - from.x, to.y - from.y)
    fingers.set(event.pointerId, to)
    if (travelled <= CLICK_SLACK) return
    if (other === undefined) {
      target.move(pan(target.camera(), to.x - from.x, to.y - from.y))
      return
    }
    const apartBefore = Math.max(1, Math.hypot(from.x - other.x, from.y - other.y))
    const apartNow = Math.max(1, Math.hypot(to.x - other.x, to.y - other.y))
    const moved = pan(target.camera(), (to.x - from.x) / 2, (to.y - from.y) / 2)
    target.move(zoomAt(moved, (to.x + other.x) / 2, (to.y + other.y) / 2, apartNow / apartBefore))
  })

  const lift = (event: PointerEvent) => {
    const known = fingers.delete(event.pointerId)
    if (known && event.type === 'pointerup' && fingers.size === 0 && travelled <= CLICK_SLACK) {
      const place = spot(event)
      target.click(place.x, place.y)
    }
  }
  canvas.addEventListener('pointerup', lift)
  canvas.addEventListener('pointercancel', lift)

  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault()
      const place = spot(event)
      const pixels = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1)
      target.move(zoomAt(target.camera(), place.x, place.y, Math.exp(-pixels * (event.ctrlKey ? 0.01 : 0.0016))))
    },
    { passive: false },
  )

  const zoomMiddle = (factor: number) =>
    target.move(zoomAt(target.camera(), canvas.clientWidth / 2, canvas.clientHeight / 2, factor))

  canvas.addEventListener('keydown', (event) => {
    // Ctrl and plus belong to the browser, as does Alt and left.
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const camera = target.camera()
    if (event.key === 'ArrowLeft') target.move(pan(camera, KEY_PAN, 0))
    else if (event.key === 'ArrowRight') target.move(pan(camera, -KEY_PAN, 0))
    else if (event.key === 'ArrowUp') target.move(pan(camera, 0, KEY_PAN))
    else if (event.key === 'ArrowDown') target.move(pan(camera, 0, -KEY_PAN))
    else if (event.key === '+' || event.key === '=') zoomMiddle(KEY_ZOOM)
    else if (event.key === '-') zoomMiddle(1 / KEY_ZOOM)
    else if (event.key === '0') target.fit()
    else return
    event.preventDefault()
  })
}
