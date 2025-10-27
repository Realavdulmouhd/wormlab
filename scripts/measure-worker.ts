import { readFileSync } from 'node:fs'
import { parentPort } from 'node:worker_threads'
import type { Assumptions } from '../src/model/assumptions.ts'
import { decodeGraph, type GraphFile } from '../src/model/graph.ts'
import type { Defense } from '../src/model/outbreak.ts'
import { reachBySeed, summarize } from '../src/model/repeat.ts'

export interface Case {
  start: string
  defenses: Defense[]
  rules: Assumptions
  runs: number
}

const graph = decodeGraph(
  JSON.parse(readFileSync(new URL('../public/data/graph.json', import.meta.url), 'utf8')) as GraphFile,
)

parentPort?.on('message', ({ start, defenses, rules, runs }: Case) => {
  const counts = reachBySeed(graph, graph.names.indexOf(start), new Set(defenses), rules, runs)
  parentPort?.postMessage(summarize(counts))
})
