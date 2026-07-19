/** Positions of the best matches. Within one group, names keep their order, which is by downloads. */
export function findPackages(names: string[], query: string, limit: number): number[] {
  const wanted = query.trim().toLowerCase()
  if (wanted === '') return []
  const exact: number[] = []
  const starts: number[] = []
  const contains: number[] = []
  names.forEach((name, index) => {
    const place = name.toLowerCase().indexOf(wanted)
    if (place === -1) return
    const afterScope = name.slice(name.indexOf('/') + 1).toLowerCase()
    if (name.toLowerCase() === wanted) exact.push(index)
    else if (place === 0 || afterScope.startsWith(wanted)) starts.push(index)
    else contains.push(index)
  })
  return [...exact, ...starts, ...contains].slice(0, limit)
}
