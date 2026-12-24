import assert from 'node:assert/strict'
import { test } from 'node:test'
import { encodeGraph } from '../scripts/encode-graph.ts'
import { findUsernames } from '../scripts/find-usernames.ts'
import type { RegistryPackage } from '../scripts/registry.ts'
import { decodeGraph, LINK_TAKES_CURRENT, LINK_TAKES_PATCH } from '../src/model/graph.ts'
import { tenPackages } from './fixtures/ten-packages.ts'

const usernames = tenPackages.flatMap((pkg) => pkg.maintainers)

function linksOf(dependencies: Record<string, string>, target: Partial<RegistryPackage> = {}) {
  const base = { version: '1.4.0', installScript: false, trustedPublisher: false, maintainers: ['someone'] }
  const graph = decodeGraph(
    encodeGraph(
      [
        { ...base, name: 'app', dependencies },
        { ...base, name: 'lib', dependencies: {}, ...target },
      ],
      '2026-12-24',
    ),
  )
  return Array.from(graph.linkTarget, (to, link) => ({
    to: graph.names[to],
    range: graph.ranges[graph.linkRange[link]!],
    current: (graph.linkFlags[link]! & LINK_TAKES_CURRENT) !== 0,
    patch: (graph.linkFlags[link]! & LINK_TAKES_PATCH) !== 0,
  }))
}

test('records what each range lets through', () => {
  assert.deepEqual(linksOf({ lib: '^1.2.0' }), [{ to: 'lib', range: '^1.2.0', current: true, patch: true }])
  assert.deepEqual(linksOf({ lib: '1.4.0' }), [{ to: 'lib', range: '1.4.0', current: true, patch: false }])
  assert.deepEqual(linksOf({ lib: '~1.3.0' }), [{ to: 'lib', range: '~1.3.0', current: false, patch: false }])
  assert.deepEqual(linksOf({ lib: '^0.4.0' }, { version: '0.4.9' }), [{ to: 'lib', range: '^0.4.0', current: true, patch: true }])
})

test('an empty range means any version, as npm reads it', () => {
  assert.deepEqual(linksOf({ lib: '' }), [{ to: 'lib', range: '*', current: true, patch: true }])
})

test('an alias links to the real package', () => {
  assert.deepEqual(linksOf({ 'lib-old': 'npm:lib@^1.0.0' }), [{ to: 'lib', range: '^1.0.0', current: true, patch: true }])
})

test('leaves out git links, tags, workspace ranges and packages off the list', () => {
  assert.deepEqual(linksOf({ lib: 'github:someone/lib' }), [])
  assert.deepEqual(linksOf({ lib: 'next' }), [])
  assert.deepEqual(linksOf({ lib: 'workspace:*' }), [])
  assert.deepEqual(linksOf({ missing: '^1.0.0' }), [])
})

test('two ways of naming one dependency make two links, not a crash', () => {
  assert.equal(linksOf({ lib: '^1.0.0', 'lib-old': 'npm:lib@~1.0.0' }).length, 2)
})

test('dependents are the reverse of dependencies', () => {
  const graph = decodeGraph(encodeGraph(tenPackages, '2026-12-24'))
  const apple = graph.names.indexOf('apple')
  const dependents = Array.from(graph.dependentLinks.subarray(graph.dependentStart[apple], graph.dependentStart[apple + 1]), (link) => graph.names[graph.linkSource[link]!])
  assert.deepEqual(dependents.sort(), ['bread', 'dates'])
})

test('groups packages by account without shipping who the account is', () => {
  const file = encodeGraph(tenPackages, '2026-12-24')
  const groups = file.accounts.map((packages) => packages.map((index) => file.names[index]).sort().join('+')).sort()
  assert.deepEqual(groups, ['apple+honey', 'bread+eggs', 'cider+figs', 'dates', 'grape', 'iris', 'jam'])
  assert.deepEqual(findUsernames(file, usernames), [])
})

test('two builds of the same packages give the same file, whatever order the maintainers arrive in', () => {
  const shared = tenPackages.map((pkg) => ({ ...pkg, maintainers: [...pkg.maintainers, 'zoe', 'abe'] }))
  const reversed = shared.map((pkg) => ({ ...pkg, maintainers: pkg.maintainers.toReversed() }))
  const first = JSON.stringify(encodeGraph(shared, '2026-12-24'))
  assert.equal(JSON.stringify(encodeGraph(shared, '2026-12-24')), first)
  assert.equal(JSON.stringify(encodeGraph(reversed, '2026-12-24')), first)
})

test('accounts are sorted by their package numbers, and the shorter list goes first on a tie', () => {
  const pkg = { version: '1.0.0', dependencies: {}, installScript: false, trustedPublisher: false }
  const packages = Array.from({ length: 11 }, (_, index) => ({ ...pkg, name: `p${index}`, maintainers: [] as string[] }))
  const owned = { ann: [2, 10], bob: [10], cat: [2], dan: [0, 9], eve: [2, 3] }
  for (const [name, items] of Object.entries(owned)) for (const item of items) packages[item]!.maintainers.push(name)
  assert.deepEqual(encodeGraph(packages, '2026-12-24').accounts, [[0, 9], [2], [2, 3], [2, 10], [10]])
})

test('the data ID follows the packages and leaves out the collection date', () => {
  const file = encodeGraph(tenPackages, '2026-12-24')
  assert.equal(encodeGraph(tenPackages, '2027-01-02').id, file.id)
  const changed = tenPackages.map((pkg) => (pkg.name === 'iris' ? { ...pkg, version: '1.0.1' } : pkg))
  assert.notEqual(encodeGraph(changed, '2026-12-24').id, file.id)
})

test('the username check catches a leak in a value, a key or a longer string', () => {
  const file = encodeGraph(tenPackages, '2026-12-24')
  assert.deepEqual(findUsernames({ ...file, owners: ['bob'] }, usernames), ['bob'])
  assert.deepEqual(findUsernames({ ...file, owners: { cat: [1] } }, usernames), ['cat'])
  assert.deepEqual(findUsernames({ ...file, ranges: ['github:dan/thing'] }, usernames), ['dan'])
})

test('the username check allows a public package name and nothing beside it', () => {
  const file = encodeGraph(tenPackages, '2026-12-24')
  assert.deepEqual(findUsernames(file, ['apple']), [])
  assert.deepEqual(findUsernames({ ...file, note: 'apple' }, ['apple']), ['apple'])
})

test('the username check leaves public version strings alone, release tags included', () => {
  const file = encodeGraph(tenPackages, '2026-12-24')
  assert.deepEqual(findUsernames({ ...file, versions: ['1.0.0-bob.1'] }, usernames), [])
  assert.deepEqual(findUsernames({ ...file, versions: ['bob'] }, usernames), ['bob'])
})
