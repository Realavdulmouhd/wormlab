import { ASSUMPTIONS } from '../model/assumptions.ts'
import { drawsFor } from '../model/dice.ts'
import { decodeGraph, type Graph, type GraphFile, MAP_SIZE } from '../model/graph.ts'
import { type Defense, DEFENSES, NO_DEFENSES, NONE, type Outbreak, reachedAt, runOutbreak } from '../model/outbreak.ts'
import { countAccounts, countReached, typicalSeed } from '../model/repeat.ts'
import { type Camera, fitCamera, toScreen, zoomAt } from './camera.ts'
import { element, textElement } from './elements.ts'
import { drawsSlowly } from './frame-speed.ts'
import { listenForGestures } from './map-gestures.ts'
import { createMapView, packageAt } from './map-view.ts'
import { createCurve } from './outbreak-curve.ts'
import { createPackageSearch } from './package-search.ts'
import { createPathPanel, describePackage } from './path-panel.ts'
import { createPlayback } from './playback.ts'
import { createRepeatPanel } from './repeat-panel.ts'
import { drawShareImage } from './share-image.ts'
import { LARGEST_SEED, readShareLink, type Run, writeShareLink } from './share-link.ts'
import { createStory } from './story.ts'
import { count, counted, DEFENSE_WORDS, hours, listDefenses, percent } from './wording.ts'

const FIRST_PACKAGE = 'keyv'
const RUN_MS = 12_000
/** Space between a dot and its name, plus a margin at the edge of the map. */
const MARK_GAP = 22
const STORY_SEEN_KEY = 'wormlab-intro-seen'

const FRAMES_TO_JUDGE = 40
const DOTS_WHEN_SLOW = 6000

const canvas = element('map', HTMLCanvasElement)
const mapNote = element('map-note', HTMLParagraphElement)
const playButton = element('play', HTMLButtonElement)
const anotherButton = element('another', HTMLButtonElement)
const storyButton = element('replay-story', HTMLButtonElement)
const result = element('result', HTMLElement)
const announcement = element('announce', HTMLParagraphElement)
const shareNote = element('share-note', HTMLParagraphElement)

async function loadGraph(): Promise<Graph> {
  const response = await fetch('./data/graph.json')
  if (!response.ok) throw new Error(`The package graph did not load (HTTP ${response.status}). Reload the page to try again.`)
  const file = (await response.json()) as GraphFile
  if (file.format !== 1) throw new Error('The page and its package graph are from different versions. Reload the page.')
  return decodeGraph(file)
}

function startPage(graph: Graph): void {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
  const firstPackage = Math.max(0, graph.names.indexOf(FIRST_PACKAGE))
  let run: Run = { start: firstPackage, seed: 1, defenses: NO_DEFENSES }
  let outbreak: Outbreak | undefined
  let undefended: Outbreak | undefined
  let reachedMinutes: number[] = []
  let accountMinutes: number[] = []
  let selected = NONE
  let selectedState = ''
  /** What the visitor should know for as long as the page is open. */
  let standingNote = ''
  let untouchedLimit = graph.names.length
  let frameTimes: number[] = []
  let drawQueued = false
  let userMovedMap = false
  let camera: Camera = fitCamera({ width: 1, height: 1 }, MAP_SIZE, { top: 0, right: 0, bottom: 0, left: 0 })

  const view = createMapView(canvas, graph, queueDraw)
  const curve = createCurve(element('curve', HTMLElement))
  const repeats = createRepeatPanel(graph, element('repeats', HTMLElement))
  const search = createPackageSearch(graph, (item) => change({ start: item }))
  const path = createPathPanel(graph, () => {
    selected = NONE
    drawMarks()
  })
  const story = createStory(handOver)
  const playback = createPlayback((minute, frameMs) => {
    showCounts(minute)
    refreshPath()
    judgeSpeed(frameMs)
    queueDraw()
  })

  function queueDraw(): void {
    if (drawQueued) return
    drawQueued = true
    requestAnimationFrame(() => {
      drawQueued = false
      view?.draw({ camera, minute: playback.minute, untouchedLimit, pulse: !calm.matches })
      drawMarks()
    })
  }

  function judgeSpeed(frameMs: number): void {
    if (view === undefined || frameMs === 0 || untouchedLimit === DOTS_WHEN_SLOW) return
    frameTimes.push(frameMs)
    if (frameTimes.length < FRAMES_TO_JUDGE) return
    const slow = drawsSlowly(frameTimes)
    frameTimes = []
    if (!slow) return
    untouchedLimit = DOTS_WHEN_SLOW
    standingNote = `This device is drawing slowly, so the map shows the ${count(DOTS_WHEN_SLOW)} most downloaded packages and every reached one. The simulation still uses all ${count(graph.names.length)}.`
    note('')
  }

  function note(text: string): void {
    mapNote.textContent = [standingNote, text].filter((part) => part !== '').join(' ')
  }

  const marks = element('marks', HTMLElement)
  const startMark = marks.appendChild(textElement('span', '', 'mark start'))
  const selectedMark = marks.appendChild(textElement('span', '', 'mark selected'))

  function drawMarks(): void {
    putMark(startMark, run.start)
    putMark(selectedMark, selected === run.start ? NONE : selected)
  }

  function putMark(mark: HTMLElement, item: number): void {
    mark.hidden = item === NONE || view === undefined
    if (mark.hidden) return
    const place = toScreen(camera, graph.x[item]!, graph.y[item]!)
    const flipped = place.x > canvas.clientWidth / 2
    const room = (flipped ? place.x : canvas.clientWidth - place.x) - MARK_GAP
    mark.replaceChildren(textElement('span', graph.names[item]!))
    mark.style.setProperty('--room', `${Math.max(room, 0)}px`)
    mark.classList.toggle('flipped', flipped)
    mark.style.transform = `translate(${place.x}px, ${place.y}px)`
  }

  function fit(): void {
    userMovedMap = false
    const narrow = canvas.clientWidth < 700
    camera = fitCamera({ width: canvas.clientWidth, height: canvas.clientHeight }, MAP_SIZE, {
      top: narrow ? 92 : 20,
      right: 12,
      bottom: canvas.clientHeight < 480 ? 48 : narrow ? 96 : 112,
      left: 12,
    })
    queueDraw()
  }

  function moveMap(next: Camera): void {
    userMovedMap = true
    camera = next
    queueDraw()
  }

  function showCounts(minute: number): void {
    const passed = (minutes: number[]) => {
      const ahead = minutes.findIndex((at) => at > minute)
      return count(ahead === -1 ? minutes.length : ahead)
    }
    element('count-packages', HTMLElement).textContent = outbreak ? passed(reachedMinutes) : '0'
    element('count-accounts', HTMLElement).textContent = outbreak ? passed(accountMinutes) : '0'
    element('count-minutes', HTMLElement).textContent = count(Math.floor(minute))
    curve.showUntil(minute)
  }

  /** Shows a new choice with nothing run yet. */
  function choose(next: Run): void {
    run = next
    outbreak = undefined
    undefended = undefined
    selected = NONE
    path.hide()
    repeats.cancel()
    result.hidden = true
    view?.showOutbreak(undefined, undefined)
    search.show(run.start)
    for (const defense of DEFENSES) element(`defense-${defense}`, HTMLInputElement).checked = run.defenses.has(defense)
    element('start-facts', HTMLParagraphElement).textContent = describePackage(graph, run.start)
    element('key-spared', HTMLLIElement).hidden = run.defenses.size === 0
    element('curve', HTMLElement).replaceChildren()
    playButton.textContent = 'Start outbreak'
    playback.show(0)
  }

  function change(part: Partial<Run>): void {
    story.interrupt()
    clearAddress()
    note('')
    choose({ ...run, ...part })
  }

  /** The address may still hold a shared run, and copying it would share the wrong one. */
  function clearAddress(): void {
    if (window.location.hash !== '') window.history.replaceState(null, '', window.location.pathname + window.location.search)
  }

  function simulate(): void {
    outbreak = runOutbreak(graph, run.start, run.defenses, drawsFor(run.seed))
    undefended = run.defenses.size > 0 ? runOutbreak(graph, run.start, NO_DEFENSES, drawsFor(run.seed)) : undefined
    reachedMinutes = minutesReached(outbreak)
    accountMinutes = Array.from(outbreak.accountTakenAt)
      .filter((minute) => minute !== Infinity)
      .sort((a, b) => a - b)
    const before = undefended
    view?.showOutbreak(outbreak, before && Float64Array.from(graph.names, (_, item) => reachedAt(before, item)))
    curve.show(reachedMinutes, before && minutesReached(before))
  }

  function minutesReached(of: Outbreak): number[] {
    return graph.names
      .map((_, item) => reachedAt(of, item))
      .filter((minute) => minute !== Infinity)
      .sort((a, b) => a - b)
  }

  function playRun(durationMs: number, onEnd: () => void): void {
    simulate()
    const last = ASSUMPTIONS.windowMinutes
    if (calm.matches) {
      playback.show(last)
      onEnd()
    } else playback.play(0, last, durationMs, onEnd)
  }

  function startOutbreak(): void {
    story.interrupt()
    const watched = selected
    choose(run)
    if (watched !== NONE) select(watched)
    playButton.textContent = 'Start again'
    playRun(RUN_MS, showResult)
  }

  function showResult(): void {
    if (outbreak === undefined) return
    const used = DEFENSES.filter((defense) => run.defenses.has(defense))
    const reached = counted(reachedMinutes.length, 'package', 'packages')
    const accounts = counted(accountMinutes.length, 'account', 'accounts')
    const comparison = undefended
      ? ` The same dice with no defenses reach ${count(minutesReached(undefended).length)}.`
      : ''
    const text = `Run ${run.seed} from ${graph.names[run.start]} with ${listDefenses(used)}: ${reached} reached and ${accounts} taken in ${ASSUMPTIONS.windowMinutes} minutes.${comparison}`
    element('result-text', HTMLParagraphElement).textContent = text
    announcement.textContent = `Simulated result. ${text}`
    shareNote.textContent = ''
    listReached(outbreak)
    result.hidden = false
    void repeats.show(run.start, run.defenses)
  }

  function listReached(from: Outbreak): void {
    const inOrder = graph.names
      .map((_, item) => item)
      .filter((item) => reachedAt(from, item) !== Infinity)
      .sort((a, b) => reachedAt(from, a) - reachedAt(from, b) || a - b)
    const details = element('reached', HTMLDetailsElement)
    const list = element('reached-list', HTMLOListElement)
    details.open = false
    list.replaceChildren()
    // A run can reach thousands of packages, so the rows wait until someone opens the list.
    details.ontoggle = () => {
      if (details.open && list.childElementCount === 0) list.replaceChildren(...inOrder.map(reachedRow))
    }
  }

  function reachedRow(item: number): HTMLLIElement {
    const row = document.createElement('li')
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'text'
    button.textContent = graph.names[item]!
    button.addEventListener('click', () => {
      select(item)
      path.takeFocus()
    })
    row.append(button)
    return row
  }

  function select(item: number): void {
    selected = item
    selectedState = ''
    refreshPath()
    drawMarks()
  }

  /** Redraws the open path only when the worm arrives, since this runs on every frame. */
  function refreshPath(): void {
    if (selected === NONE) return
    const arrival = outbreak ? reachedAt(outbreak, selected) : Infinity
    const undefendedArrival = undefended ? reachedAt(undefended, selected) : Infinity
    const state = `${arrival <= playback.minute} ${undefendedArrival <= playback.minute}`
    if (state === selectedState) return
    selectedState = state
    path.show(selected, outbreak, playback.minute, undefendedArrival)
  }

  function playStory(): void {
    const name = graph.names[firstPackage]!
    const seed = typicalSeed(graph, firstPackage)
    const waiting: ReadonlySet<Defense> = new Set(['waiting'])
    const outcome = (defenses: ReadonlySet<Defense>) => {
      const ended = runOutbreak(graph, firstPackage, defenses, drawsFor(seed))
      return `${counted(countReached(ended), 'package', 'packages')} and ${counted(countAccounts(ended), 'account', 'accounts')}`
    }
    clearAddress()
    note('')
    rememberStory()
    choose({ start: firstPackage, seed, defenses: NO_DEFENSES })
    story.play(
      [
        { ms: 6000, text: 'Each dot is a package: a piece of code that other programs download and reuse. npm is the public shelf they sit on.' },
        { ms: 6000, text: `This one is ${name}. Suppose a thief steals the account of someone who can publish it. This is a simulation.` },
        { ms: 8000, text: `The thief publishes a poisoned update. Projects that use ${name} download it without anyone checking.`, begin: () => playRun(14_000, () => {}) },
        { ms: 6000, text: 'Some of those projects belong to people who publish packages too. Their accounts are stolen, and their packages carry the worm further.' },
        { ms: 5000, text: `After ${hours(ASSUMPTIONS.windowMinutes)} of simulated time, the worm has ${outcome(NO_DEFENSES)}.` },
        {
          ms: 9000,
          text: `Same dice again, but now ${percent(ASSUMPTIONS.share.waiting.on)} of projects wait ${hours(ASSUMPTIONS.waitingPeriodMinutes)} before they install anything new. The worm gets ${outcome(waiting)}.`,
          begin: () => {
            choose({ ...run, defenses: waiting })
            playRun(7000, () => {})
          },
        },
      ],
      calm.matches,
    )
  }

  function handOver(): void {
    choose({ ...run, start: firstPackage, defenses: new Set(['waiting']) })
    note('Your turn. The waiting period is on. Pick a package and press Start outbreak.')
  }

  buildDefenseSwitches((defense, on) => {
    const defenses = new Set(run.defenses)
    if (on) defenses.add(defense)
    else defenses.delete(defense)
    change({ defenses })
  })

  playButton.addEventListener('click', () => {
    note('')
    startOutbreak()
  })
  anotherButton.addEventListener('click', () => {
    change({ seed: run.seed === LARGEST_SEED ? 1 : run.seed + 1 })
    startOutbreak()
  })
  storyButton.addEventListener('click', playStory)

  element('copy-link', HTMLButtonElement).addEventListener('click', async () => {
    const link = new URL(writeShareLink(graph, run), window.location.href).href
    try {
      await navigator.clipboard.writeText(link)
      shareNote.textContent = 'Link copied. It replays this outbreak.'
    } catch {
      // Clipboard access can be refused. The address bar still gives the visitor something to copy.
      window.history.replaceState(null, '', link)
      shareNote.textContent = 'The browser blocked copying. The link is in the address bar.'
    }
  })
  element('save-image', HTMLButtonElement).addEventListener('click', async () => {
    if (outbreak === undefined) return
    try {
      const picture = URL.createObjectURL(await drawShareImage(graph, run, outbreak))
      const link = document.createElement('a')
      link.href = picture
      link.download = `wormlab-simulated-${graph.names[run.start]!.replace(/[^a-z0-9.-]+/gi, '-').replace(/^-/, '')}-run-${run.seed}.png`
      link.click()
      setTimeout(() => URL.revokeObjectURL(picture), 10_000)
      shareNote.textContent = 'Image saved.'
    } catch (error) {
      shareNote.textContent = error instanceof Error ? error.message : 'The image could not be saved.'
    }
  })

  canvas.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') path.close()
  })

  if (view) {
    listenForGestures(canvas, {
      camera: () => camera,
      move: moveMap,
      fit,
      click: (x, y) => {
        const isReached = (item: number) => outbreak !== undefined && reachedAt(outbreak, item) <= playback.minute
        const item = packageAt(graph, camera, x, y, isReached, untouchedLimit)
        if (item !== NONE) select(item)
      },
    })
    const zoomMiddle = (factor: number) => moveMap(zoomAt(camera, canvas.clientWidth / 2, canvas.clientHeight / 2, factor))
    element('zoom-in', HTMLButtonElement).addEventListener('click', () => zoomMiddle(1.6))
    element('zoom-out', HTMLButtonElement).addEventListener('click', () => zoomMiddle(1 / 1.6))
    element('zoom-fit', HTMLButtonElement).addEventListener('click', fit)
    const matchSize = () => {
      view.resize(canvas.clientWidth, canvas.clientHeight)
      if (userMovedMap) queueDraw()
      else fit()
    }
    // The observer first reports after a frame is drawn, and dots drawn at an unknown size can fill the screen.
    matchSize()
    new ResizeObserver(matchSize).observe(canvas)
  } else {
    document.body.classList.add('no-map')
    standingNote = "This browser can't draw the map because WebGL 2 is off or missing. The simulation still runs, and the result lists the packages it reached."
  }

  element('data-note', HTMLParagraphElement).textContent = `${count(graph.names.length)} of npm's most downloaded packages, ${count(graph.linkTarget.length)} dependency links and ${count(graph.accountCount)} accounts, collected ${graph.collected}. Account names are removed.`
  for (const button of [playButton, anotherButton, storyButton]) button.disabled = false

  function openSharedRun(): boolean {
    const shared = readShareLink(graph, window.location.hash)
    if (shared.kind === 'none') return false
    story.interrupt()
    if (shared.kind === 'broken') {
      choose(run)
      note(`That link ${shared.problem}, so nothing was replayed. Pick a package to start a run.`)
      return true
    }
    choose(shared.run)
    note(
      shared.exact
        ? ''
        : 'The data or the model changed after this link was made, so the numbers can differ from the ones you were sent.',
    )
    startOutbreak()
    return true
  }

  window.addEventListener('hashchange', openSharedRun)
  note('')
  choose(run)
  if (!openSharedRun() && view && !storySeen()) playStory()
}

function buildDefenseSwitches(onSwitch: (defense: Defense, on: boolean) => void): void {
  element('share-on', HTMLElement).textContent = `${percent(ASSUMPTIONS.share.waiting.on)} of`
  const group = element('defenses', HTMLFieldSetElement)
  for (const defense of DEFENSES) {
    const label = document.createElement('label')
    const box = document.createElement('input')
    box.type = 'checkbox'
    box.id = `defense-${defense}`
    box.addEventListener('change', () => onSwitch(defense, box.checked))
    const words = textElement('span', DEFENSE_WORDS[defense].name)
    words.append(textElement('span', DEFENSE_WORDS[defense].rule, 'fine'))
    label.append(box, words)
    group.append(label)
  }
}

function storySeen(): boolean {
  try {
    return localStorage.getItem(STORY_SEEN_KEY) !== null
  } catch {
    // Storage can be blocked. The intro then plays on each visit and stays easy to skip.
    return false
  }
}

function rememberStory(): void {
  try {
    localStorage.setItem(STORY_SEEN_KEY, 'yes')
  } catch {
    // Nothing to do: see storySeen.
  }
}

try {
  startPage(await loadGraph())
} catch (error) {
  mapNote.textContent = error instanceof Error ? error.message : 'The page could not start. Reload to try again.'
  throw error
}
