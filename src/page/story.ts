import { element } from './elements.ts'

interface Scene {
  text: string
  ms: number
  begin?: () => void
}

/**
 * Shows scenes one after another. `onFinish` runs after the last scene or the skip
 * button. `interrupt` ends the intro without it, for when the visitor takes over.
 */
export function createStory(onFinish: () => void) {
  const box = element('story', HTMLElement)
  const text = element('story-text', HTMLParagraphElement)
  const progress = element('story-progress', HTMLElement)
  const nextButton = element('story-next', HTMLButtonElement)
  let scenes: Scene[] = []
  let shown = 0
  let byHand = false
  let timer = 0

  function play(all: Scene[], advanceByHand: boolean): void {
    interrupt()
    scenes = all
    shown = 0
    byHand = advanceByHand
    nextButton.hidden = !byHand
    box.classList.toggle('by-hand', byHand)
    box.hidden = false
    showNext()
  }

  function showNext(): void {
    const scene = scenes[shown]
    if (scene === undefined) {
      finish()
      return
    }
    if (!byHand) {
      moveProgress(scene.ms)
      timer = window.setTimeout(showNext, scene.ms)
    }
    text.textContent = scene.text
    shown += 1
    scene.begin?.()
  }

  function moveProgress(ms: number): void {
    const total = scenes.reduce((sum, scene) => sum + scene.ms, 0)
    const before = scenes.slice(0, shown).reduce((sum, scene) => sum + scene.ms, 0)
    progress.style.transitionDuration = '0ms'
    progress.style.transform = `scaleX(${before / total})`
    // Reading the width makes the browser apply the starting point before the move begins.
    void progress.offsetWidth
    progress.style.transitionDuration = `${ms}ms`
    progress.style.transform = `scaleX(${(before + ms) / total})`
  }

  function interrupt(): void {
    clearTimeout(timer)
    box.hidden = true
  }

  function finish(): void {
    if (box.hidden) return
    interrupt()
    onFinish()
  }

  nextButton.addEventListener('click', showNext)
  element('story-skip', HTMLButtonElement).addEventListener('click', finish)
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') finish()
  })

  return { play, interrupt }
}
