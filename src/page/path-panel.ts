import { explain, type Step } from '../model/explain.ts'
import type { Graph } from '../model/graph.ts'
import { type Outbreak, reachedAt } from '../model/outbreak.ts'
import { element, textElement } from './elements.ts'
import { count, counted } from './wording.ts'

function describeStep(graph: Graph, step: Step): string {
  if (step.kind === 'link') {
    return `${graph.names[step.package]} depends on ${graph.names[step.dependency]}. Its range, ${step.range}, lets this version in.`
  }
  if (step.kind === 'published') return `The worm publishes a poisoned ${graph.names[step.package]}.`
  if (step.kind === 'installed') return `The project behind ${graph.names[step.package]} runs an install and gets the poisoned code.`
  const owned = graph.accountStart[step.account + 1]! - graph.accountStart[step.account]!
  const canPublish = `It can publish ${counted(owned, 'package', 'packages')} on this map.`
  return step.project === undefined
    ? `Account ${count(step.account)} is stolen. ${canPublish}`
    : `That install gives away account ${count(step.account)}. ${canPublish}`
}

export function createPathPanel(graph: Graph, onClose: () => void) {
  const panel = element('path', HTMLElement)
  const title = element('path-title', HTMLHeadingElement)
  const summary = element('path-summary', HTMLParagraphElement)
  const list = element('path-steps', HTMLOListElement)
  let openedFrom: Element | null = null

  function close(): void {
    if (panel.hidden) return
    const hadFocus = panel.contains(document.activeElement)
    panel.hidden = true
    onClose()
    if (hadFocus && openedFrom instanceof HTMLElement) openedFrom.focus()
  }
  element('path-close', HTMLButtonElement).addEventListener('click', close)
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close()
  })

  function show(item: number, outbreak: Outbreak | undefined, minute: number, wouldHaveBeen: number): void {
    title.textContent = `${graph.names[item]} ${graph.versions[item]}`
    const arrival = outbreak ? reachedAt(outbreak, item) : Infinity
    const steps = outbreak && arrival <= minute ? explain(graph, outbreak, item) : []
    summary.textContent =
      steps.length > 0
        ? `Reached in this simulation after ${counted(Math.round(arrival), 'minute', 'minutes')}. The path:`
        : wouldHaveBeen <= minute
          ? `Not reached. With no defenses, the same dice reach it after ${counted(Math.round(wouldHaveBeen), 'minute', 'minutes')}.`
          : `Not reached. ${describePackage(graph, item)}`
    list.replaceChildren(
      ...steps.map((step) => {
        const row = document.createElement('li')
        row.className = step.kind
        row.append(textElement('b', step.kind === 'link' ? '' : `${Math.round(step.minute)} min`), textElement('span', describeStep(graph, step)))
        return row
      }),
    )
    panel.hidden = false
  }

  /** Moves focus into the panel. Closing it puts focus back. */
  function takeFocus(): void {
    openedFrom = document.activeElement
    title.focus()
  }

  return { show, takeFocus, close, hide: () => (panel.hidden = true) }
}

export function describePackage(graph: Graph, item: number): string {
  const dependents = graph.dependentStart[item + 1]! - graph.dependentStart[item]!
  const accounts = graph.maintainerStart[item + 1]! - graph.maintainerStart[item]!
  return [
    `${counted(accounts, 'account', 'accounts')} can publish it.`,
    `${counted(dependents, 'package', 'packages')} on this map ${dependents === 1 ? 'depends' : 'depend'} on it directly.`,
    graph.installScript[item] ? 'It runs its own install script.' : '',
    graph.trustedPublisher[item] ? 'A trusted build published its latest version.' : '',
  ]
    .filter((sentence) => sentence !== '')
    .join(' ')
}
