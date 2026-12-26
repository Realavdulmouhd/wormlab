import { ASSUMPTIONS } from '../model/assumptions.ts'
import { counted } from './wording.ts'

const SPANS = 24
const SPAN_MINUTES = ASSUMPTIONS.windowMinutes / SPANS
const HEIGHT = 56
const SVG = 'http://www.w3.org/2000/svg'

/** New packages reached in each ten-minute span, as outbreak reports draw cases per day. */
function perSpan(minutes: number[]): number[] {
  const spans = new Array<number>(SPANS).fill(0)
  for (const minute of minutes) spans[Math.min(SPANS - 1, Math.floor(minute / SPAN_MINUTES))]! += 1
  return spans
}

/** `undefended` is the same outbreak with no defenses, drawn as an outline behind the bars. */
export function createCurve(holder: HTMLElement) {
  const chart = document.createElementNS(SVG, 'svg')
  chart.setAttribute('viewBox', `0 0 ${SPANS * 10} ${HEIGHT}`)
  chart.setAttribute('preserveAspectRatio', 'none')
  chart.setAttribute('role', 'img')
  const caption = document.createElement('p')
  let bars: SVGRectElement[] = []

  function box(span: number, amount: number, most: number, className: string): SVGRectElement {
    const bar = document.createElementNS(SVG, 'rect')
    const height = (amount / most) * (HEIGHT - 2)
    bar.setAttribute('x', String(span * 10 + 1))
    bar.setAttribute('width', '8')
    bar.setAttribute('y', String(HEIGHT - height))
    bar.setAttribute('height', String(height))
    bar.setAttribute('class', className)
    return bar
  }

  function show(minutes: number[], undefended: number[] | undefined): void {
    const reached = perSpan(minutes)
    const before = undefended && perSpan(undefended)
    const most = Math.max(1, ...reached, ...(before ?? []))
    const outlines = (before ?? []).map((amount, span) => box(span, amount, most, 'undefended'))
    bars = reached.map((amount, span) => box(span, amount, most, 'reached'))
    const targets = reached.map((amount, span) => {
      const target = box(span, most, most, 'target')
      const title = document.createElementNS(SVG, 'title')
      const from = span * SPAN_MINUTES
      title.textContent =
        `Minutes ${from} to ${from + SPAN_MINUTES}: ${counted(amount, 'package', 'packages')}` +
        (before ? `, ${before[span]} with no defenses` : '')
      target.append(title)
      return target
    })
    chart.replaceChildren(...outlines, ...bars, ...targets)
    const peak = reached.indexOf(Math.max(...reached))
    chart.setAttribute(
      'aria-label',
      `New packages reached per ${SPAN_MINUTES} minutes. The most, ${reached[peak]}, came in minutes ${peak * SPAN_MINUTES} to ${(peak + 1) * SPAN_MINUTES}.`,
    )
    caption.textContent = before
      ? `New packages per ${SPAN_MINUTES} minutes. Outline: same dice, no defenses.`
      : `New packages per ${SPAN_MINUTES} minutes`
    holder.replaceChildren(caption, chart)
  }

  function showUntil(minute: number): void {
    bars.forEach((bar, span) => bar.classList.toggle('ahead', span * SPAN_MINUTES > minute))
  }

  return { show, showUntil }
}
