interface Playback {
  readonly minute: number
  play(from: number, to: number, durationMs: number, onEnd: () => void): void
  /** Stops and shows one moment. */
  show(minute: number): void
}

export function createPlayback(onMinute: (minute: number, frameMs: number) => void): Playback {
  let minute = 0
  let frame = 0

  return {
    get minute() {
      return minute
    },
    play(from, to, durationMs, onEnd) {
      cancelAnimationFrame(frame)
      let before: number | undefined
      let elapsed = 0
      const step = (now: number) => {
        const frameMs = before === undefined ? 0 : now - before
        before = now
        // A tab in the background gets no frames. Without the cap the run would jump on return.
        elapsed += Math.min(frameMs, 250)
        minute = Math.min(to, from + ((to - from) * elapsed) / durationMs)
        onMinute(minute, frameMs)
        if (elapsed < durationMs) frame = requestAnimationFrame(step)
        else onEnd()
      }
      frame = requestAnimationFrame(step)
    },
    show(next) {
      cancelAnimationFrame(frame)
      minute = next
      onMinute(minute, 0)
    },
  }
}
