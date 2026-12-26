import assert from 'node:assert/strict'
import { test } from 'node:test'
import { encodeGraph } from '../scripts/encode-graph.ts'
import { ASSUMPTIONS, type Assumptions } from '../src/model/assumptions.ts'
import { type Draw, drawsFor, type Roll } from '../src/model/dice.ts'
import { decodeGraph, type Graph } from '../src/model/graph.ts'
import { type Defense, DEFENSES, NO_DEFENSES, reachedAt, runOutbreak } from '../src/model/outbreak.ts'
import { explain } from '../src/model/explain.ts'
import { tenPackages } from './fixtures/ten-packages.ts'

const graph = decodeGraph(encodeGraph(tenPackages, '2026-12-24'))
const id = (name: string) => graph.names.indexOf(name)

const rules: Assumptions = {
  ...ASSUMPTIONS,
  windowMinutes: 100,
  publishEveryMinutes: 10,
  packagesPerAccount: 100,
  installEveryMinutes: 40,
  theftChance: 0.5,
  waitingPeriodMinutes: 1000,
  lockfileRefreshChance: 0,
  importTheftChance: 0,
  share: {
    waiting: { today: 0, on: 1 },
    lockfiles: { today: 0, on: 1 },
    trusted: { today: 0, on: 1 },
    scripts: { today: 0, on: 1 },
  },
}

/** Installs fall on minutes 20, 60 and 100. Only bread's project holds a token worth stealing. Eggs is published before bread. */
const handPicked: Roll = (draw: Draw, item: number) => {
  if (draw === 'installPhase') return 0.5
  if (draw === 'theft') return item === id('bread') ? 0 : 0.9
  if (draw === 'publishOrder') return item === id('bread') ? 0.8 : 0.2
  return 0.5
}

function timeline(defenses: ReadonlySet<Defense>, over: Partial<Assumptions> = {}, roll: Roll = handPicked) {
  const outbreak = runOutbreak(graph, id('apple'), defenses, roll, { ...rules, ...over })
  return outbreak.events.map((event) =>
    event.kind === 'account' ? `${event.minute} account` : `${event.minute} ${event.kind} ${graph.names[event.package]}`,
  )
}

test('ten packages, no defenses, matches the run worked out by hand', () => {
  assert.deepEqual(timeline(NO_DEFENSES), [
    '0 account',
    '0 published apple',
    '10 published honey',
    '20 installed bread',
    '20 installed cider',
    '20 installed jam',
    '20 account',
    '30 published eggs',
    '40 published bread',
    '60 installed grape',
  ])
})

test('a waiting period leaves only the first account', () => {
  assert.deepEqual(timeline(new Set(['waiting'])), ['0 account', '0 published apple', '10 published honey'])
})

test('a waiting period shorter than the outbreak only delays installs', () => {
  assert.deepEqual(timeline(new Set(['waiting']), { waitingPeriodMinutes: 30 }), [
    '0 account',
    '0 published apple',
    '10 published honey',
    '60 installed bread',
    '60 installed cider',
    '60 installed jam',
    '60 account',
    '70 published eggs',
    '80 published bread',
    // Eggs is a minute-70 release, so grape's project may take it from minute 100, just as it installs.
    '100 installed grape',
  ])
})

test('lockfiles stop projects from pulling the new version', () => {
  assert.deepEqual(timeline(new Set(['lockfiles'])), ['0 account', '0 published apple', '10 published honey'])
})

test('a locked project installs the new version only when its draw falls below the refresh chance', () => {
  const refreshes: Roll = (draw, item) => {
    if (draw !== 'lockfileRefresh') return handPicked(draw, item)
    if (item === id('cider')) return 0.24
    return item === id('jam') ? 0.25 : 0.9
  }
  assert.deepEqual(timeline(new Set(['lockfiles']), { lockfileRefreshChance: 0.25 }, refreshes), [
    '0 account',
    '0 published apple',
    '10 published honey',
    '20 installed cider',
  ])
})

test('trusted publishing stops a stolen token from publishing, except for the start', () => {
  assert.deepEqual(timeline(new Set(['trusted'])), [
    '0 account',
    '0 published apple',
    '20 installed bread',
    '20 installed cider',
    '20 installed jam',
    '20 account',
  ])
})

test('scripts off lets the version in but keeps the token safe', () => {
  assert.deepEqual(timeline(new Set(['scripts'])), [
    '0 account',
    '0 published apple',
    '10 published honey',
    '20 installed bread',
    '20 installed cider',
    '20 installed jam',
  ])
})

test('with scripts off, a token is lost at the import share of the usual chance', () => {
  // Half of 0.5 is 0.25. Bread falls below it, and cider only below the usual 0.5.
  const thefts: Roll = (draw, item) => {
    if (draw !== 'theft') return handPicked(draw, item)
    if (item === id('bread')) return 0.24
    return item === id('cider') ? 0.25 : 0.9
  }
  assert.deepEqual(timeline(new Set(['scripts']), { importTheftChance: 0.5 }, thefts), [
    '0 account',
    '0 published apple',
    '10 published honey',
    '20 installed bread',
    '20 installed cider',
    '20 installed jam',
    '20 account',
    '30 published eggs',
    '40 published bread',
    '60 installed grape',
  ])
})

test('the dice pick which of several maintainers loses an account', () => {
  const pkg = { version: '1.0.0', installScript: false, trustedPublisher: false }
  const shared = decodeGraph(
    encodeGraph(
      [
        { ...pkg, name: 'start', dependencies: {}, maintainers: ['ann', 'bob', 'cat'] },
        { ...pkg, name: 'app', dependencies: { start: '^1.0.0' }, maintainers: ['dan', 'eve', 'fay'] },
        ...['ann', 'bob', 'cat', 'dan', 'eve', 'fay'].map((owner) => ({ ...pkg, name: `by-${owner}`, dependencies: {}, maintainers: [owner] })),
      ],
      '2026-12-24',
    ),
  )
  const publishedWith = (startAccount: number, installer: number) => {
    const roll: Roll = (draw) => {
      if (draw === 'startAccount') return startAccount
      if (draw === 'installer') return installer
      return draw === 'theft' ? 0 : 0.5
    }
    const outbreak = runOutbreak(shared, 0, NO_DEFENSES, roll, rules)
    return shared.names.filter((name, item) => name.startsWith('by-') && outbreak.publishedAt[item] !== Infinity)
  }
  assert.deepEqual(publishedWith(0, 0.99), ['by-ann', 'by-fay'])
  assert.deepEqual(publishedWith(0.34, 0.34), ['by-bob', 'by-eve'])
  assert.deepEqual(publishedWith(0.99, 0), ['by-cat', 'by-dan'])
})

test('nothing happens after the window closes', () => {
  assert.equal(timeline(NO_DEFENSES, { windowMinutes: 30 }).at(-1), '30 published eggs')
})

test('one account publishes no more packages than the cap', () => {
  assert.ok(!timeline(NO_DEFENSES, { packagesPerAccount: 1 }).includes('10 published honey'))
})

test('explains the whole path from the start to a package', () => {
  const outbreak = runOutbreak(graph, id('apple'), NO_DEFENSES, handPicked, rules)
  const steps = explain(graph, outbreak, id('grape')).map((step) => {
    if (step.kind === 'account') return `account via ${step.project === undefined ? 'theft' : graph.names[step.project]} at ${step.minute}`
    if (step.kind === 'link') return `${graph.names[step.package]} uses ${graph.names[step.dependency]} ${step.range}`
    return `${step.kind} ${graph.names[step.package]} at ${step.minute}`
  })
  assert.deepEqual(steps, [
    'account via theft at 0',
    'published apple at 0',
    'bread uses apple ^1.0.0',
    'installed bread at 20',
    'account via bread at 20',
    'published eggs at 30',
    'grape uses eggs ~1.0.0',
    'installed grape at 60',
  ])
  assert.deepEqual(explain(graph, outbreak, id('iris')), [])
})

test('the same seed gives the same outbreak', () => {
  const run = () => runOutbreak(graph, id('apple'), NO_DEFENSES, drawsFor(7))
  assert.deepEqual(run(), run())
})

test('a loop, a self link and a package without maintainers all finish', () => {
  const base = { version: '1.0.0', installScript: false, trustedPublisher: false }
  const odd = decodeGraph(
    encodeGraph(
      [
        { ...base, name: 'loop-a', dependencies: { 'loop-b': '*', 'loop-a': '*' }, maintainers: [] },
        { ...base, name: 'loop-b', dependencies: { 'loop-a': '*' }, maintainers: ['x'] },
      ],
      '2026-12-24',
    ),
  )
  const outbreak = runOutbreak(odd, 0, NO_DEFENSES, handPicked, rules)
  assert.equal(outbreak.events[0]?.kind, 'published')
  assert.ok(explain(odd, outbreak, 1).length > 0)
})

function randomGraph(seed: number): Graph {
  const draw = drawsFor(seed)
  const size = 120
  const at = (item: number, most: number) => Math.floor(draw('publishOrder', item) * most)
  return decodeGraph(
    encodeGraph(
      Array.from({ length: size }, (_, index) => ({
        name: `p${index}`,
        version: '1.2.3',
        installScript: false,
        trustedPublisher: false,
        maintainers: [`m${at(index + 1000, 40)}`, `m${at(index + 2000, 40)}`],
        dependencies: Object.fromEntries(
          [3000, 4000, 5000].map((offset) => [`p${at(index + offset, size)}`, ['^1.0.0', '1.2.3', '~1.2.0', '>1.2.3'][at(index + offset * 7, 4)] ?? '*']),
        ),
      })),
      '2026-12-24',
    ),
  )
}

test('adding a defense never lets the worm reach a package it had missed, or reach one sooner', () => {
  const everyMix = Array.from({ length: 16 }, (_, bits) => DEFENSES.filter((_, index) => bits & (1 << index)))
  let compared = 0
  for (let seed = 1; seed <= 40; seed += 1) {
    const net = randomGraph(seed)
    for (const mix of everyMix) {
      const before = runOutbreak(net, seed, new Set(mix), drawsFor(seed))
      for (const added of DEFENSES) {
        if (mix.includes(added)) continue
        const after = runOutbreak(net, seed, new Set([...mix, added]), drawsFor(seed))
        for (let item = 0; item < net.names.length; item += 1) {
          assert.ok(reachedAt(after, item) >= reachedAt(before, item), `seed ${seed}, ${mix.join('+')} then ${added}, package ${item}`)
          compared += 1
        }
      }
    }
  }
  assert.equal(compared, 40 * 32 * 120)
})
