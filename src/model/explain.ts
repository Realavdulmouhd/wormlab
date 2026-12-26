import type { Graph } from './graph.ts'
import { NONE, type Outbreak } from './outbreak.ts'

export type Step =
  /** `project` is missing for the theft the run starts with. */
  | { kind: 'account'; minute: number; account: number; project?: number }
  | { kind: 'published'; minute: number; package: number }
  | { kind: 'link'; package: number; dependency: number; range: string }
  | { kind: 'installed'; minute: number; package: number }

/** Every step from the first theft to the package, oldest first. Empty when the worm never got there. */
export function explain(graph: Graph, outbreak: Outbreak, item: number): Step[] {
  const steps: Step[] = []
  let current = item
  let arrivedByInstall = outbreak.installedAt[item]! < outbreak.publishedAt[item]!
  if (!arrivedByInstall && outbreak.publishedAt[item] === Infinity) return steps

  for (;;) {
    if (arrivedByInstall) {
      const installMinute = outbreak.installedAt[current]!
      steps.push({ kind: 'installed', minute: installMinute, package: current })
      current = followLinks(graph, outbreak, current, steps)
    }
    steps.push({ kind: 'published', minute: outbreak.publishedAt[current]!, package: current })
    const account = outbreak.publishedBy[current]!
    if (account === NONE) break
    const project = outbreak.accountTakenIn[account]!
    const minute = outbreak.accountTakenAt[account]!
    if (project === NONE) {
      steps.push({ kind: 'account', minute, account })
      break
    }
    steps.push({ kind: 'account', minute, account, project })
    current = project
    arrivedByInstall = true
  }
  return steps.reverse()
}

/** Walks from a project down its dependency tree to the poisoned release and returns that package. */
function followLinks(graph: Graph, outbreak: Outbreak, project: number, steps: Step[]): number {
  let current = project
  for (;;) {
    const link = outbreak.carriedLink[current]!
    const dependency = graph.linkTarget[link]!
    steps.push({ kind: 'link', package: current, dependency, range: graph.ranges[graph.linkRange[link]!]! })
    if (outbreak.carriedFromRelease[current]) return dependency
    current = dependency
  }
}
