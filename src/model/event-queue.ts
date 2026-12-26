interface Entry<T> {
  minute: number
  order: number
  value: T
}

/** A binary heap that hands back the earliest entry, and the one added first when minutes tie. */
export function createEventQueue<T>() {
  const heap: Entry<T>[] = []
  let added = 0

  const comesFirst = (a: Entry<T>, b: Entry<T>) => a.minute < b.minute || (a.minute === b.minute && a.order < b.order)

  function add(minute: number, value: T): void {
    const entry = { minute, order: added, value }
    added += 1
    let hole = heap.length
    heap.push(entry)
    while (hole > 0) {
      const parent = (hole - 1) >> 1
      if (!comesFirst(entry, heap[parent]!)) break
      heap[hole] = heap[parent]!
      hole = parent
    }
    heap[hole] = entry
  }

  function takeFirst(): Entry<T> | undefined {
    const first = heap[0]
    const last = heap.pop()
    if (last === undefined || heap.length === 0) return first
    let hole = 0
    for (;;) {
      let child = hole * 2 + 1
      if (child >= heap.length) break
      if (child + 1 < heap.length && comesFirst(heap[child + 1]!, heap[child]!)) child += 1
      if (!comesFirst(heap[child]!, last)) break
      heap[hole] = heap[child]!
      hole = child
    }
    heap[hole] = last
    return first
  }

  return { add, takeFirst }
}
