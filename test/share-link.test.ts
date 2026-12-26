import assert from 'node:assert/strict'
import { test } from 'node:test'
import { encodeGraph } from '../scripts/encode-graph.ts'
import { ASSUMPTIONS } from '../src/model/assumptions.ts'
import { decodeGraph } from '../src/model/graph.ts'
import { readShareLink, writeShareLink } from '../src/page/share-link.ts'
import { tenPackages } from './fixtures/ten-packages.ts'

const scoped = { ...tenPackages[0]!, name: '@fruit/kiwi+lime' }
const graph = decodeGraph(encodeGraph([...tenPackages, scoped], '2026-12-24'))

test('a link gives back the run it was made from', () => {
  const run = { start: 10, seed: 41, defenses: new Set(['waiting', 'scripts'] as const) }
  assert.deepEqual(readShareLink(graph, writeShareLink(graph, run)), { kind: 'run', run, exact: true })
})

test('says when the link was made under other assumptions', () => {
  const link = writeShareLink(graph, { start: 0, seed: 1, defenses: new Set() }, { ...ASSUMPTIONS, theftChance: 0.3 })
  const read = readShareLink(graph, link)
  assert.equal(read.kind === 'run' && read.exact, false)
})

test('says when the link was made from other data', () => {
  const link = writeShareLink(graph, { start: 0, seed: 1, defenses: new Set() })
  const read = readShareLink({ ...graph, id: 'ffffffffffff' }, link)
  assert.equal(read.kind === 'run' && read.exact, false)
})

test('no fragment means no link', () => {
  assert.deepEqual(readShareLink(graph, ''), { kind: 'none' })
  assert.deepEqual(readShareLink(graph, '#'), { kind: 'none' })
})

test('refuses a tampered link and says which part is wrong', () => {
  const problem = (hash: string) => {
    const read = readShareLink(graph, hash)
    assert.equal(read.kind, 'broken', hash)
    return read.kind === 'broken' ? read.problem : ''
  }
  const rest = `&g=${graph.id}`
  assert.match(problem(`#p=left-pad&s=1&d=${rest}`), /package/)
  assert.match(problem(`#p=__proto__&s=1&d=${rest}`), /package/)
  for (const seed of ['0', '-1', '1.5', '1e3', 'NaN', '', '4294967296', '99999999999999999999']) {
    assert.match(problem(`#p=apple&s=${seed}&d=${rest}`), /run number/)
  }
  assert.match(problem(`#p=apple&s=1&d=waiting.magic${rest}`), /defense/)
  assert.match(problem(`#p=apple&s=1&d=waiting.waiting${rest}`), /twice/)
  assert.match(problem(`#p=apple&s=1&d=toString${rest}`), /defense/)
  assert.match(problem('#p=apple&s=1&d='), /data/)
  assert.match(problem(`#p=apple&s=1&d=${rest}&m=hello`), /rules/)
  assert.match(problem('#%E0%A4%A'), /package/)
  assert.match(problem('#<img src=x onerror=alert(1)>'), /package/)
})
