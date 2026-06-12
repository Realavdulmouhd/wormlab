/** About 33 frames a second. */
const SLOW_FRAME_MS = 30

/** Judges by the middle frame, since loading the page makes a few long ones on any device. */
export function drawsSlowly(frameTimes: number[]): boolean {
  const middle = frameTimes.toSorted((a, b) => a - b)[Math.floor(frameTimes.length / 2)]
  return middle !== undefined && middle > SLOW_FRAME_MS
}
