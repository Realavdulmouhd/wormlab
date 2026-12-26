import assert from 'node:assert/strict'
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { cachePath, openCache } from '../scripts/cache.ts'
import type { RegistryPackage } from '../scripts/registry.ts'

function cacheFile(t: TestContext): string {
  const folder = mkdtempSync(join(tmpdir(), 'wormlab-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  return join(folder, 'nested', 'packages.jsonl')
}

function pkg(name: string): RegistryPackage {
  return { name, version: '1.0.0', dependencies: {}, installScript: false, trustedPublisher: false, maintainers: [] }
}

test('a second run sees what the first one saved', (t) => {
  const file = cacheFile(t)
  openCache(file, '2026-12-24').save(pkg('a'))
  assert.deepEqual([...openCache(file, '2026-12-25').entries.values()], [{ fetched: '2026-12-24', package: pkg('a') }])
})

test('a line cut short by a crash is skipped, and the next save still works', (t) => {
  const file = cacheFile(t)
  openCache(file, '2026-12-24').save(pkg('a'))
  appendFileSync(file, '{"fetched":"2026-12-24","pack')
  openCache(file, '2026-12-24').save(pkg('b'))
  assert.deepEqual([...openCache(file, '2026-12-24').entries.keys()], ['a', 'b'])
})

test('answers older than seven days are fetched again', (t) => {
  const file = cacheFile(t)
  openCache(file, '2026-12-01').save(pkg('a'))
  assert.equal(openCache(file, '2026-12-08').entries.size, 1)
  assert.equal(openCache(file, '2026-12-09').entries.size, 0)
  assert.equal(readFileSync(file, 'utf8'), '', 'expired answers hold usernames, so they leave the disk too')
})

test('an empty cache variable does not put the cache inside the repo', (t) => {
  const names = ['WORMLAB_CACHE', 'XDG_CACHE_HOME', 'LOCALAPPDATA']
  const before = names.map((name) => process.env[name])
  t.after(() => names.forEach((name, index) => {
    if (before[index] === undefined) delete process.env[name]
    else process.env[name] = before[index]
  }))
  for (const name of names) process.env[name] = ''
  assert.ok(isAbsolute(cachePath()))
})
