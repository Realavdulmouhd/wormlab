/** What the build script ships. Packages, ranges and accounts are referred to by position. */
export interface GraphFile {
  format: 1
  /** Changes when the packages, links or accounts do, so a shared link can tell whether it still replays exactly. The collection date doesn't count. */
  id: string
  /** UTC day the newest answer was fetched. */
  collected: string
  names: string[]
  versions: string[]
  installScript: number[]
  trustedPublisher: number[]
  ranges: string[]
  /** For each package, how many of the links that follow belong to it. */
  linkCounts: number[]
  linkTargets: number[]
  linkRanges: number[]
  linkFlags: number[]
  /** Packages each account can publish. An account's number is its place when these lists are sorted. */
  accounts: number[][]
  x: number[]
  y: number[]
}

/** Positions run from 0 to this in both directions. */
export const MAP_SIZE = 10_000

/** The range allows the version that is latest today. */
export const LINK_TAKES_CURRENT = 1
/** The range allows a patch release on top of today's latest. */
export const LINK_TAKES_PATCH = 2

/** Lists of lists are flat: the entries for item i sit from start[i] up to start[i + 1]. */
export interface Graph {
  id: string
  collected: string
  names: string[]
  versions: string[]
  installScript: Uint8Array
  trustedPublisher: Uint8Array
  ranges: string[]
  linkSource: Uint32Array
  linkTarget: Uint32Array
  linkRange: Uint32Array
  linkFlags: Uint8Array
  dependencyStart: Uint32Array
  dependentStart: Uint32Array
  dependentLinks: Uint32Array
  accountCount: number
  accountStart: Uint32Array
  accountPackages: Uint32Array
  maintainerStart: Uint32Array
  maintainers: Uint32Array
  x: Float32Array
  y: Float32Array
}

export function decodeGraph(file: GraphFile): Graph {
  const size = file.names.length
  const linkSource = new Uint32Array(file.linkTargets.length)
  const dependencyStart = startsFrom(file.linkCounts)
  for (let item = 0; item < size; item += 1) linkSource.fill(item, dependencyStart[item], dependencyStart[item + 1])

  const linkTarget = Uint32Array.from(file.linkTargets)
  const dependents = groupBy(linkTarget, size)

  const accountStart = startsFrom(file.accounts.map((packages) => packages.length))
  const accountPackages = Uint32Array.from(file.accounts.flat())
  const slots = groupBy(accountPackages, size)
  const maintainers = new Uint32Array(accountPackages.length)
  const accountOfSlot = new Uint32Array(accountPackages.length)
  file.accounts.forEach((_, account) => accountOfSlot.fill(account, accountStart[account], accountStart[account + 1]))
  slots.members.forEach((slot, position) => (maintainers[position] = accountOfSlot[slot]!))

  return {
    id: file.id,
    collected: file.collected,
    names: file.names,
    versions: file.versions,
    installScript: flagsFrom(file.installScript, size),
    trustedPublisher: flagsFrom(file.trustedPublisher, size),
    ranges: file.ranges,
    linkSource,
    linkTarget,
    linkRange: Uint32Array.from(file.linkRanges),
    linkFlags: Uint8Array.from(file.linkFlags),
    dependencyStart,
    dependentStart: dependents.start,
    dependentLinks: dependents.members,
    accountCount: file.accounts.length,
    accountStart,
    accountPackages,
    maintainerStart: slots.start,
    maintainers,
    x: Float32Array.from(file.x),
    y: Float32Array.from(file.y),
  }
}

function startsFrom(counts: number[]): Uint32Array {
  const start = new Uint32Array(counts.length + 1)
  counts.forEach((count, index) => (start[index + 1] = start[index]! + count))
  return start
}

function flagsFrom(positions: number[], size: number): Uint8Array {
  const flags = new Uint8Array(size)
  for (const position of positions) flags[position] = 1
  return flags
}

/** Lists the positions in `keys` that hold each key, in ascending order. */
function groupBy(keys: Uint32Array, size: number): { start: Uint32Array; members: Uint32Array } {
  const counts = new Array<number>(size).fill(0)
  for (const key of keys) counts[key]! += 1
  const start = startsFrom(counts)
  const next = start.slice()
  const members = new Uint32Array(keys.length)
  keys.forEach((key, position) => {
    members[next[key]!] = position
    next[key]! += 1
  })
  return { start, members }
}
