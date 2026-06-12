/** Finds an element that index.html must contain. */
export function element<T extends Element>(id: string, type: new () => T): T {
  const found = document.getElementById(id)
  if (!(found instanceof type)) throw new Error(`index.html has no ${type.name} with the ID "${id}".`)
  return found
}

export function textElement(tag: 'p' | 'span' | 'li' | 'b', text: string, className = ''): HTMLElement {
  const made = document.createElement(tag)
  made.textContent = text
  if (className !== '') made.className = className
  return made
}
