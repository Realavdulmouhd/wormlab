import { drawsFor } from '../model/dice.ts'
import type { Graph } from '../model/graph.ts'
import { type Defense, NO_DEFENSES, runOutbreak } from '../model/outbreak.ts'
import { countReached, REPEAT_RUNS, type Spread, summarize } from '../model/repeat.ts'
import { textElement } from './elements.ts'
import { count } from './wording.ts'

const WORK_SLICE_MS = 8

/** Runs the same start 200 times in short slices, so the map keeps moving meanwhile. */
export function createRepeatPanel(graph: Graph, holder: HTMLElement) {
  let current = 0

  async function show(start: number, defenses: ReadonlySet<Defense>): Promise<void> {
    current += 1
    const mine = current
    holder.replaceChildren(textElement('p', `Running ${REPEAT_RUNS} more outbreaks from here.`, 'fine'))
    const rows = [{ name: 'No defenses', defenses: NO_DEFENSES }]
    if (defenses.size > 0) rows.push({ name: 'With your defenses', defenses })

    const spreads: { name: string; spread: Spread }[] = []
    for (const row of rows) {
      const counts: number[] = []
      while (counts.length < REPEAT_RUNS) {
        await new Promise((resume) => setTimeout(resume, 0))
        if (mine !== current) return
        const sliceEnd = performance.now() + WORK_SLICE_MS
        while (counts.length < REPEAT_RUNS && performance.now() < sliceEnd) {
          counts.push(countReached(runOutbreak(graph, start, row.defenses, drawsFor(counts.length + 1))))
        }
      }
      spreads.push({ name: row.name, spread: summarize(counts) })
    }
    draw(spreads)
  }

  function draw(rows: { name: string; spread: Spread }[]): void {
    const most = Math.max(...rows.map((row) => row.spread.high), 1)
    const table = document.createElement('table')
    table.createCaption().textContent = `Packages reached over ${REPEAT_RUNS} runs. The line covers nine runs in ten, the tick is the middle one. With ${REPEAT_RUNS} runs the middle is rough.`
    for (const { name, spread } of rows) {
      const row = table.insertRow()
      const head = document.createElement('th')
      head.scope = 'row'
      head.textContent = name
      row.append(head)
      const numbers = row.insertCell()
      numbers.append(textElement('b', count(spread.median)), ` (${count(spread.low)} to ${count(spread.high)})`)
      const track = document.createElement('div')
      track.className = 'track'
      const line = document.createElement('i')
      line.style.left = `${(spread.low / most) * 100}%`
      line.style.width = `${((spread.high - spread.low) / most) * 100}%`
      const tick = document.createElement('i')
      tick.className = 'middle'
      tick.style.left = `${(spread.median / most) * 100}%`
      track.append(line, tick)
      numbers.append(track)
    }
    holder.replaceChildren(table)
  }

  function cancel(): void {
    current += 1
    holder.replaceChildren()
  }

  return { show, cancel }
}
