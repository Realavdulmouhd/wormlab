import type { Graph } from '../model/graph.ts'
import { element, textElement } from './elements.ts'
import { findPackages } from './find-packages.ts'
import { count } from './wording.ts'

const MOST_MATCHES = 8

export function createPackageSearch(graph: Graph, onPick: (item: number) => void) {
  const input = element('search', HTMLInputElement)
  const list = element('matches', HTMLUListElement)
  let matches: number[] = []
  let active = -1
  let picked = 0

  function close(): void {
    list.hidden = true
    input.setAttribute('aria-expanded', 'false')
    input.removeAttribute('aria-activedescendant')
  }

  function open(): void {
    matches = findPackages(graph.names, input.value, MOST_MATCHES)
    active = matches.length > 0 ? 0 : -1
    if (input.value.trim() === '') {
      close()
      return
    }
    const rows = matches.map((item, position) => {
      const row = textElement('li', graph.names[item]!)
      row.id = `match-${position}`
      row.role = 'option'
      row.addEventListener('pointerdown', (event) => event.preventDefault())
      row.addEventListener('click', () => pick(item))
      return row
    })
    list.replaceChildren(...rows)
    if (matches.length === 0) {
      const empty = textElement('li', `Not among these ${count(graph.names.length)} packages.`, 'empty')
      empty.role = 'option'
      empty.ariaDisabled = 'true'
      list.append(empty)
    }
    list.hidden = false
    input.setAttribute('aria-expanded', 'true')
    highlight()
  }

  function highlight(): void {
    matches.forEach((_, position) => {
      const row = list.children[position]
      if (row) row.ariaSelected = String(position === active)
    })
    if (active === -1) input.removeAttribute('aria-activedescendant')
    else input.setAttribute('aria-activedescendant', `match-${active}`)
  }

  function pick(item: number): void {
    show(item)
    close()
    onPick(item)
  }

  function show(item: number): void {
    picked = item
    input.value = graph.names[item]!
  }

  input.disabled = false
  input.addEventListener('input', open)
  input.addEventListener('focus', () => input.select())
  input.addEventListener('blur', () => {
    close()
    show(picked)
  })
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      close()
      show(picked)
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (list.hidden) open()
      else if (matches.length > 0) {
        active = (active + (event.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length
        highlight()
      }
    } else if (event.key === 'Enter' && !list.hidden) {
      const item = matches[active]
      if (item !== undefined) pick(item)
    }
  })

  return { show }
}
