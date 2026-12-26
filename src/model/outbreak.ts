import { ASSUMPTIONS, type Assumptions } from './assumptions.ts'
import type { Draw, Roll } from './dice.ts'
import { createEventQueue } from './event-queue.ts'
import { type Graph, LINK_TAKES_CURRENT, LINK_TAKES_PATCH } from './graph.ts'

export const DEFENSES = ['waiting', 'lockfiles', 'trusted', 'scripts'] as const
export type Defense = (typeof DEFENSES)[number]
export const NO_DEFENSES: ReadonlySet<Defense> = new Set()

export const NONE = -1

type OutbreakEvent =
  /** A stolen account publishes a poisoned patch release of a package. */
  | { kind: 'published'; minute: number; package: number; account: number }
  /** A package's own project runs an install that brings in poisoned code. */
  | { kind: 'installed'; minute: number; package: number }
  /** An install in `project` hands the worm a publishing account. NONE marks the theft that starts it all. */
  | { kind: 'account'; minute: number; account: number; project: number }

export interface Outbreak {
  start: number
  events: OutbreakEvent[]
  publishedAt: Float64Array
  publishedBy: Int32Array
  installedAt: Float64Array
  /** The link that first put poisoned code in a package's dependency tree. */
  carriedLink: Int32Array
  /** 1 when that link leads to a poisoned release, 0 when it leads to another package that only depends on one. */
  carriedFromRelease: Uint8Array
  accountTakenAt: Float64Array
  accountTakenIn: Int32Array
}

const ADOPTION_DRAW: Record<Defense, Draw> = {
  waiting: 'usesWaiting',
  lockfiles: 'usesLockfiles',
  trusted: 'usesTrusted',
  scripts: 'usesScripts',
}

type Pending =
  | { kind: 'publish'; package: number; account: number }
  | { kind: 'install'; package: number }
  | { kind: 'takeAccount'; account: number; project: number }

/**
 * Follows the earliest way the worm can get anywhere. Defenses only remove ways or
 * delay them, which is why adding one can never help the worm.
 */
export function runOutbreak(
  graph: Graph,
  start: number,
  defenses: ReadonlySet<Defense>,
  roll: Roll,
  rules: Assumptions = ASSUMPTIONS,
): Outbreak {
  const size = graph.names.length
  const outbreak: Outbreak = {
    start,
    events: [],
    publishedAt: new Float64Array(size).fill(Infinity),
    publishedBy: new Int32Array(size).fill(NONE),
    installedAt: new Float64Array(size).fill(Infinity),
    carriedLink: new Int32Array(size).fill(NONE),
    carriedFromRelease: new Uint8Array(size),
    accountTakenAt: new Float64Array(graph.accountCount).fill(Infinity),
    accountTakenIn: new Int32Array(graph.accountCount).fill(NONE),
  }
  const queue = createEventQueue<Pending>()

  const follows = (defense: Defense, item: number) =>
    roll(ADOPTION_DRAW[defense], item) < rules.share[defense][defenses.has(defense) ? 'on' : 'today']

  function schedule(minute: number, pending: Pending): void {
    if (minute <= rules.windowMinutes) queue.add(minute, pending)
  }

  function pickMaintainer(item: number, draw: Draw): number {
    const first = graph.maintainerStart[item]!
    const count = graph.maintainerStart[item + 1]! - first
    return count === 0 ? NONE : graph.maintainers[first + Math.floor(roll(draw, item) * count)]!
  }

  function scheduleInstall(item: number, minute: number): void {
    if (follows('lockfiles', item) && roll('lockfileRefresh', item) >= rules.lockfileRefreshChance) return
    const allowedFrom = follows('waiting', item) ? minute + rules.waitingPeriodMinutes : minute
    const phase = roll('installPhase', item) * rules.installEveryMinutes
    const rounds = Math.max(0, Math.ceil((allowedFrom - phase) / rules.installEveryMinutes))
    schedule(phase + rounds * rules.installEveryMinutes, { kind: 'install', package: item })
  }

  /** npm resolves the whole tree in one install, so poisoned code sits below every dependent at once. */
  function carryUp(from: number, minute: number): void {
    // Nearest dependents first, so the path shown for a package is a shortest one.
    const pending = [{ item: from, flag: LINK_TAKES_PATCH }]
    for (const next of pending) {
      for (let slot = graph.dependentStart[next.item]!; slot < graph.dependentStart[next.item + 1]!; slot += 1) {
        const link = graph.dependentLinks[slot]!
        const dependent = graph.linkSource[link]!
        if (outbreak.carriedLink[dependent] !== NONE || (graph.linkFlags[link]! & next.flag) === 0) continue
        outbreak.carriedLink[dependent] = link
        outbreak.carriedFromRelease[dependent] = next.flag === LINK_TAKES_PATCH ? 1 : 0
        scheduleInstall(dependent, minute)
        pending.push({ item: dependent, flag: LINK_TAKES_CURRENT })
      }
    }
  }

  function takeAccount(minute: number, account: number, project: number): void {
    if (outbreak.accountTakenAt[account] !== Infinity) return
    outbreak.accountTakenAt[account] = minute
    outbreak.accountTakenIn[account] = project
    outbreak.events.push({ kind: 'account', minute, account, project })
    const isStart = project === NONE
    const turn = (item: number) => (isStart && item === start ? -1 : roll('publishOrder', item))
    Array.from(graph.accountPackages.subarray(graph.accountStart[account], graph.accountStart[account + 1]))
      .sort((a, b) => turn(a) - turn(b) || a - b)
      .slice(0, rules.packagesPerAccount)
      .forEach((item, position) => {
        // A locked package still uses up its turn. Closing the gap would let a defense speed the worm up.
        if (follows('trusted', item) && !(isStart && item === start)) return
        const turns = isStart ? position : position + 1
        schedule(minute + turns * rules.publishEveryMinutes, { kind: 'publish', package: item, account })
      })
  }

  function publish(minute: number, item: number, account: number): void {
    if (outbreak.publishedAt[item] !== Infinity) return
    outbreak.publishedAt[item] = minute
    outbreak.publishedBy[item] = account
    outbreak.events.push({ kind: 'published', minute, package: item, account })
    carryUp(item, minute)
  }

  function install(minute: number, item: number): void {
    outbreak.installedAt[item] = minute
    outbreak.events.push({ kind: 'installed', minute, package: item })
    const chance = rules.theftChance * (follows('scripts', item) ? rules.importTheftChance : 1)
    const account = pickMaintainer(item, 'installer')
    if (account !== NONE && roll('theft', item) < chance) schedule(minute, { kind: 'takeAccount', account, project: item })
  }

  const owner = pickMaintainer(start, 'startAccount')
  if (owner === NONE) schedule(0, { kind: 'publish', package: start, account: NONE })
  else schedule(0, { kind: 'takeAccount', account: owner, project: NONE })

  for (let next = queue.takeFirst(); next !== undefined; next = queue.takeFirst()) {
    if (next.value.kind === 'publish') publish(next.minute, next.value.package, next.value.account)
    else if (next.value.kind === 'install') install(next.minute, next.value.package)
    else takeAccount(next.minute, next.value.account, next.value.project)
  }
  return outbreak
}

/** Minute the worm got to a package: it was republished, or its project installed poisoned code. Infinity if never. */
export function reachedAt(outbreak: Outbreak, item: number): number {
  return Math.min(outbreak.publishedAt[item]!, outbreak.installedAt[item]!)
}
