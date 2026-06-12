/** Screen position = map position * scale + offset. */
export interface Camera {
  scale: number
  offsetX: number
  offsetY: number
  /** Scale at which the whole map fits. Zoom limits are multiples of it. */
  fitScale: number
}

interface Edges {
  top: number
  right: number
  bottom: number
  left: number
}

const MOST_ZOOM = 40
const LEAST_ZOOM = 0.6

export function fitCamera(view: { width: number; height: number }, mapSize: number, taken: Edges): Camera {
  const width = view.width - taken.left - taken.right
  const height = view.height - taken.top - taken.bottom
  const scale = Math.max(Math.min(width, height), 1) / mapSize
  return {
    scale,
    offsetX: taken.left + (width - mapSize * scale) / 2,
    offsetY: taken.top + (height - mapSize * scale) / 2,
    fitScale: scale,
  }
}

export function toScreen(camera: Camera, x: number, y: number): { x: number; y: number } {
  return { x: x * camera.scale + camera.offsetX, y: y * camera.scale + camera.offsetY }
}

export function toMap(camera: Camera, x: number, y: number): { x: number; y: number } {
  return { x: (x - camera.offsetX) / camera.scale, y: (y - camera.offsetY) / camera.scale }
}

export function zoomAt(camera: Camera, x: number, y: number, factor: number): Camera {
  const wanted = camera.scale * factor
  const scale = Math.min(Math.max(wanted, camera.fitScale * LEAST_ZOOM), camera.fitScale * MOST_ZOOM)
  const fixed = toMap(camera, x, y)
  return { ...camera, scale, offsetX: x - fixed.x * scale, offsetY: y - fixed.y * scale }
}

export function pan(camera: Camera, byX: number, byY: number): Camera {
  return { ...camera, offsetX: camera.offsetX + byX, offsetY: camera.offsetY + byY }
}
