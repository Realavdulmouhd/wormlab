import { ASSUMPTIONS, type Assumptions } from '../model/assumptions.ts'
import type { Graph } from '../model/graph.ts'
import { type Defense, DEFENSES } from '../model/outbreak.ts'

export interface Run {
  start: number
  seed: number
  defenses: ReadonlySet<Defense>
}

type SharedRun =
  | { kind: 'none' }
  | { kind: 'broken'; problem: string }
  /** `exact` is false when the data or the assumptions changed after the link was made, so its numbers can differ. */
  | { kind: 'run'; run: Run; exact: boolean }

export const LARGEST_SEED = 2 ** 32 - 1

export function writeShareLink(graph: Graph, run: Run, rules: Assumptions = ASSUMPTIONS): string {
  const fields = new URLSearchParams({
    p: graph.names[run.start]!,
    s: String(run.seed),
    d: DEFENSES.filter((defense) => run.defenses.has(defense)).join('.'),
    g: graph.id,
    m: fingerprint(rules),
  })
  return `#${fields}`
}

export function readShareLink(graph: Graph, hash: string): SharedRun {
  if (hash.length <= 1) return { kind: 'none' }
  const fields = new URLSearchParams(hash.slice(1))

  const start = graph.names.indexOf(fields.get('p') ?? '')
  if (start === -1) return { kind: 'broken', problem: "names a package that isn't on this map" }

  const seedText = fields.get('s') ?? ''
  const seed = Number(seedText)
  if (!/^[1-9]\d{0,9}$/.test(seedText) || seed > LARGEST_SEED) {
    return { kind: 'broken', problem: 'has a run number that no run can have' }
  }

  const wanted = (fields.get('d') ?? '').split('.').filter((name) => name !== '')
  const defenses = DEFENSES.filter((defense) => wanted.includes(defense))
  if (defenses.length !== wanted.length) {
    return { kind: 'broken', problem: "names a defense twice, or one that doesn't exist" }
  }

  const dataId = fields.get('g') ?? ''
  if (!/^[0-9a-f]{12}$/.test(dataId)) return { kind: 'broken', problem: "doesn't say which data it was made from" }

  const rulesId = fields.get('m') ?? ''
  if (!/^[0-9a-f]{8}$/.test(rulesId)) return { kind: 'broken', problem: "doesn't say which rules it was made with" }

  const exact = dataId === graph.id && rulesId === fingerprint(ASSUMPTIONS)
  return { kind: 'run', run: { start, seed, defenses: new Set(defenses) }, exact }
}

/** FNV-1a, 32 bits. It only has to notice an edited number, not resist an attack. */
function fingerprint(rules: Assumptions): string {
  let hash = 0x811c9dc5
  for (const letter of JSON.stringify(rules)) hash = Math.imul(hash ^ letter.charCodeAt(0), 0x01000193)
  return (hash >>> 0).toString(16).padStart(8, '0')
}
