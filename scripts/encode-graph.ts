import { createHash } from 'node:crypto'
import semver from 'semver'
import { type GraphFile, LINK_TAKES_CURRENT, LINK_TAKES_PATCH } from '../src/model/graph.ts'
import type { RegistryPackage } from './registry.ts'

export function encodeGraph(packages: RegistryPackage[], collected: string): GraphFile {
  const positions = new Map(packages.map((pkg, index) => [pkg.name, index]))
  const rangePositions = new Map<string, number>()
  const linkCounts: number[] = []
  const linkTargets: number[] = []
  const linkRanges: number[] = []
  const linkFlags: number[] = []

  for (const pkg of packages) {
    const before = linkTargets.length
    for (const [name, spec] of Object.entries(pkg.dependencies).sort(([a], [b]) => (a < b ? -1 : 1))) {
      const wanted = readSpec(name, spec)
      const target = wanted && positions.get(wanted.name)
      if (wanted === undefined || target === undefined) continue
      linkTargets.push(target)
      linkRanges.push(rangePositions.get(wanted.range) ?? rangePositions.size)
      if (!rangePositions.has(wanted.range)) rangePositions.set(wanted.range, rangePositions.size)
      linkFlags.push(flagsFor(packages[target]!.version, wanted.range))
    }
    linkCounts.push(linkTargets.length - before)
  }

  const content = {
    names: packages.map((pkg) => pkg.name),
    versions: packages.map((pkg) => pkg.version),
    installScript: packages.flatMap((pkg, index) => (pkg.installScript ? [index] : [])),
    trustedPublisher: packages.flatMap((pkg, index) => (pkg.trustedPublisher ? [index] : [])),
    ranges: [...rangePositions.keys()],
    linkCounts,
    linkTargets,
    linkRanges,
    linkFlags,
    accounts: numberAccounts(packages),
  }
  const id = createHash('sha256').update(JSON.stringify(content)).digest('hex').slice(0, 12)
  return { format: 1, id, collected, ...content, x: [], y: [] }
}

/** Returns undefined for anything that isn't a version range on the registry: git links, tags, workspaces. */
function readSpec(name: string, spec: string): { name: string; range: string } | undefined {
  const alias = /^npm:(@?[^@]+)(?:@(.*))?$/.exec(spec)
  const range = (alias ? (alias[2] ?? '') : spec).trim() || '*'
  if (semver.validRange(range) === null) return undefined
  return { name: alias ? alias[1]! : name, range }
}

function flagsFor(latest: string, range: string): number {
  const patch = semver.inc(latest, 'patch')
  const takesCurrent = semver.satisfies(latest, range)
  const takesPatch = patch !== null && semver.satisfies(patch, range)
  return (takesCurrent ? LINK_TAKES_CURRENT : 0) | (takesPatch ? LINK_TAKES_PATCH : 0)
}

/** The order comes only from the package lists, which the file holds anyway, so a number says nothing more about who it is. */
function numberAccounts(packages: RegistryPackage[]): number[][] {
  const owned = new Map<string, number[]>()
  packages.forEach((pkg, index) => {
    for (const name of new Set(pkg.maintainers)) owned.set(name, [...(owned.get(name) ?? []), index])
  })
  return [...owned.values()].sort(compareLists)
}

function compareLists(a: number[], b: number[]): number {
  const differs = a.findIndex((item, position) => item !== b[position])
  return differs === -1 || differs >= b.length ? a.length - b.length : a[differs]! - b[differs]!
}
