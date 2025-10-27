import { readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'
import { ASSUMPTIONS, type Assumptions } from '../src/model/assumptions.ts'
import { drawsFor } from '../src/model/dice.ts'
import { decodeGraph, type GraphFile } from '../src/model/graph.ts'
import { type Defense, DEFENSES, NO_DEFENSES, reachedAt, runOutbreak } from '../src/model/outbreak.ts'
import { countAccounts, type Spread, summarize } from '../src/model/repeat.ts'
import type { Case } from './measure-worker.ts'

/** Keyv's middle result ran from 106 to 133 across four sets of 2,000 runs, and from 73 to 173 across sets of 200. */
const RUNS = 2000

/** Well-known packages picked by hand. This is not a ranking. */
const STARTS = ['keyv', 'chalk', 'react', 'vite', 'axios', 'express']
const SENSITIVITY_STARTS = ['keyv', 'chalk']
/** The six scopes StepSecurity counted most ChainDrop packages in: 385 of 444. */
const CHAINDROP_SCOPES = ['@servicetitan', '@onereach', '@or-sdk', '@ornikar', '@qlik', '@nebula.js']

/** Keyv's owner lost 11 packages between 09:35 and 10:28 UTC, about 5 minutes each. */
const CHAINDROP_PACE: Assumptions = { ...ASSUMPTIONS, publishEveryMinutes: 5 }

const graph = decodeGraph(
  JSON.parse(readFileSync(new URL('../public/data/graph.json', import.meta.url), 'utf8')) as GraphFile,
)
const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

function find(name: string): number {
  const item = graph.names.indexOf(name)
  if (item === -1) throw new Error(`${name} is not in the graph. Pick another package in scripts/measure.ts.`)
  return item
}

function spread({ median, low, high }: Spread): string {
  return `${whole.format(median)} (${whole.format(low)} to ${whole.format(high)})`
}

/** Shares the cases out over the processor's cores. Each worker takes the next one when it finishes. */
async function runCases(cases: Case[]): Promise<Map<string, Spread>> {
  const waiting = [...new Map(cases.map((each) => [JSON.stringify(each), each]))]
  const results = new Map<string, Spread>()
  const work = async () => {
    const worker = new Worker(new URL('./measure-worker.ts', import.meta.url))
    for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) {
      const [key, each] = next
      results.set(key, await new Promise<Spread>((resolve, reject) => {
        worker.once('error', reject)
        worker.once('message', (answer: Spread) => {
          worker.off('error', reject)
          resolve(answer)
        })
        worker.postMessage(each)
      }))
    }
    await worker.terminate()
  }
  await Promise.all(Array.from({ length: Math.min(availableParallelism(), waiting.length) }, work))
  return results
}

function caseFor(start: string, defenses: Defense[] = [], rules: Assumptions = ASSUMPTIONS): Case {
  find(start)
  return { start, defenses, rules, runs: RUNS }
}

function table(header: string[], rows: string[][]): string {
  return [header, header.map(() => '---'), ...rows].map((cells) => `| ${cells.join(' | ')} |`).join('\n')
}

const MIXES: Defense[][] = [[], ...DEFENSES.map((defense) => [defense]), [...DEFENSES]]

function defenseRows(): string[][] {
  return STARTS.map((name) => {
    const [without, ...withEach] = MIXES.map((mix) => resultOf(caseFor(name, mix)))
    withEach.forEach((result, index) => {
      if (result.mean > without!.mean) {
        throw new Error(`From ${name}, ${MIXES[index + 1]!.join(' and ')} made the average worse. The model has a bug.`)
      }
    })
    return [name, spread(without!), ...withEach.map(spread)]
  })
}

function guesses(): { name: string; defenses: Defense[]; rules: Assumptions[] }[] {
  const everyone = (share: number): Assumptions['share'] => ({
    waiting: { ...ASSUMPTIONS.share.waiting, on: share },
    lockfiles: { ...ASSUMPTIONS.share.lockfiles, on: share },
    trusted: { ...ASSUMPTIONS.share.trusted, on: share },
    scripts: { ...ASSUMPTIONS.share.scripts, on: share },
  })
  const scaled = (key: 'windowMinutes' | 'publishEveryMinutes' | 'installEveryMinutes' | 'theftChance' | 'lockfileRefreshChance' | 'importTheftChance') =>
    [0.5, 2].map((factor) => ({ ...ASSUMPTIONS, [key]: ASSUMPTIONS[key] * factor }))
  return [
    { name: 'Time until it stops: 120 or 480 minutes', defenses: [], rules: scaled('windowMinutes') },
    { name: 'One account publishes every 0.5 or 2 minutes', defenses: [], rules: scaled('publishEveryMinutes') },
    { name: 'A project installs every 4 or 16 hours', defenses: [], rules: scaled('installEveryMinutes') },
    { name: 'An install gives up a token 10% or 40% of the time', defenses: [], rules: scaled('theftChance') },
    { name: 'Lockfiles on, 5% or 20% refresh', defenses: ['lockfiles'], rules: scaled('lockfileRefreshChance') },
    { name: 'Scripts off, 5% or 20% run anyway', defenses: ['scripts'], rules: scaled('importTheftChance') },
    { name: 'Waiting period on, used by 50% or 95%', defenses: ['waiting'], rules: [0.5, 0.95].map((share) => ({ ...ASSUMPTIONS, share: everyone(share) })) },
  ]
}

function guessRows(): string[][] {
  return guesses().flatMap(({ name, defenses, rules }) =>
    SENSITIVITY_STARTS.map((from) => [
      name,
      from,
      ...[ASSUMPTIONS, ...rules].map((each) => spread(resultOf(caseFor(from, defenses, each)))),
    ]),
  )
}

function paceRows(): string[][] {
  return SENSITIVITY_STARTS.map((from) => [
    from,
    ...[ASSUMPTIONS, CHAINDROP_PACE].map((rules) => spread(resultOf(caseFor(from, [], rules)))),
  ])
}

function shapeRows(): string[][] {
  const start = find('keyv')
  const accounts: number[] = []
  const republished: number[] = []
  const minuteOfHalf: number[] = []
  const shareOfLargest: number[] = []
  for (let seed = 1; seed <= RUNS; seed += 1) {
    const outbreak = runOutbreak(graph, start, NO_DEFENSES, drawsFor(seed))
    accounts.push(countAccounts(outbreak))
    const byAccount = new Map<number, number>()
    const minutes: number[] = []
    graph.names.forEach((_, item) => {
      if (outbreak.publishedAt[item] !== Infinity) {
        const account = outbreak.publishedBy[item]!
        byAccount.set(account, (byAccount.get(account) ?? 0) + 1)
      }
      if (reachedAt(outbreak, item) !== Infinity) minutes.push(reachedAt(outbreak, item))
    })
    const sizes = [...byAccount.values()].sort((a, b) => b - a)
    const total = sizes.reduce((sum, size) => sum + size, 0)
    const largest = sizes.slice(0, CHAINDROP_SCOPES.length)
    republished.push(total)
    minuteOfHalf.push(minutes.sort((a, b) => a - b)[Math.floor(minutes.length / 2)]!)
    shareOfLargest.push((100 * largest.reduce((sum, size) => sum + size, 0)) / total)
  }
  return [
    ['Packages republished', spread(summarize(republished))],
    ['Accounts taken', spread(summarize(accounts))],
    ['Minute by which half the packages were reached', spread(summarize(minuteOfHalf))],
    [`Percent of republished packages from the ${CHAINDROP_SCOPES.length} busiest accounts`, spread(summarize(shareOfLargest))],
  ]
}

const results = await runCases([
  ...STARTS.flatMap((name) => MIXES.map((mix) => caseFor(name, mix))),
  ...guesses().flatMap(({ defenses, rules }) =>
    SENSITIVITY_STARTS.flatMap((from) => rules.map((each) => caseFor(from, defenses, each))),
  ),
  ...SENSITIVITY_STARTS.map((from) => caseFor(from, [], CHAINDROP_PACE)),
])

function resultOf(each: Case): Spread {
  const result = results.get(JSON.stringify(each))
  if (result === undefined) throw new Error(`No result for ${each.start}. Add its case to the list above.`)
  return result
}

const onMap = graph.names.filter((name) => CHAINDROP_SCOPES.some((scope) => name.startsWith(`${scope}/`))).length

const page = `# Results

\`npm run measure\` writes this file. Everything here is simulated.

Data collected ${graph.collected}, data ID \`${graph.id}\`: ${whole.format(graph.names.length)} packages, ${whole.format(graph.linkTarget.length)} links, ${whole.format(graph.accountCount)} accounts.

Each cell covers ${whole.format(RUNS)} runs, seeds 1 to ${whole.format(RUNS)}. It gives the middle result, then the range that holds nine runs in ten. The page does 200 runs, so its middle result can be well off the one here.

## What each defense changes

Packages reached. "All four" switches everything on.

${table(['Start', 'No defenses', 'Waiting period', 'Lockfiles', 'Trusted publishing', 'Scripts off', 'All four'], defenseRows())}

## What each guess changes

Packages reached. The first result uses the value in \`src/model/assumptions.ts\`. The next two use the lower and the higher value named in the row.

${table(['Guess', 'Start', 'As shipped', 'Lower', 'Higher'], guessRows())}

## At the pace of ChainDrop's first account

Packages reached, no defenses. ChainDrop's first account published about one package every 5 minutes. Here every stolen account does.

${table(['Start', 'As shipped, 1 minute', '5 minutes'], paceRows())}

## The shape of an outbreak from keyv

No defenses. [The model page](model.md#checked-against-two-real-outbreaks) compares these with real outbreaks.

${table(['Measure', 'Simulated'], shapeRows())}

Of the packages on the map, ${onMap} belong to the six scopes ChainDrop hit hardest (${CHAINDROP_SCOPES.join(', ')}).
`
const resultsFile = fileURLToPath(new URL('../docs/results.md', import.meta.url))
writeFileSync(resultsFile, page)
console.log(page)
