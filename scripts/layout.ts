import { forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from 'd3-force'
import { type Graph, MAP_SIZE } from '../src/model/graph.ts'

const TICKS = 150

/**
 * Pulls together packages that depend on each other or share an account. Each account
 * with several packages gets an unseen node in the middle, since linking every pair
 * would take far more links.
 */
export function placePackages(graph: Graph): { x: number[]; y: number[] } {
  const size = graph.names.length
  const nodes: SimulationNodeDatum[] = Array.from({ length: size }, () => ({}))
  const links = Array.from(graph.linkTarget, (target, link) => ({ source: graph.linkSource[link]!, target }))
  for (let account = 0; account < graph.accountCount; account += 1) {
    const packages = graph.accountPackages.subarray(graph.accountStart[account], graph.accountStart[account + 1])
    if (packages.length < 2) continue
    const hub = nodes.push({}) - 1
    for (const item of packages) links.push({ source: item, target: hub })
  }

  const degree = new Uint32Array(nodes.length)
  for (const link of links) {
    degree[link.source]! += 1
    degree[link.target]! += 1
  }
  const weakest = links.map((link) => 1 / Math.min(degree[link.source]!, degree[link.target]!))

  const simulation = forceSimulation(nodes)
    .force('links', forceLink(links).distance(14).strength((_, index) => Math.min(0.6, weakest[index]!)))
    .force('spread', forceManyBody().strength(-9).theta(1.5))
    .force('x', forceX(0).strength(0.035))
    .force('y', forceY(0).strength(0.035))
    .alphaDecay(1 - 0.001 ** (1 / TICKS))
    .stop()
  simulation.tick(TICKS)

  const placed = nodes.slice(0, size)
  const x = placed.map((node) => node.x ?? 0)
  const y = placed.map((node) => node.y ?? 0)
  const left = least(x)
  const top = least(y)
  const span = Math.max(-least(x.map((value) => -value)) - left, -least(y.map((value) => -value)) - top, 1)
  const toMap = (value: number, from: number) => Math.round(((value - from) / span) * MAP_SIZE)
  return { x: x.map((value) => toMap(value, left)), y: y.map((value) => toMap(value, top)) }
}

function least(values: number[]): number {
  return values.reduce((lowest, value) => Math.min(lowest, value), Infinity)
}
