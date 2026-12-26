import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type { RegistryPackage } from './registry.ts'

interface CacheEntry {
  /** UTC day, YYYY-MM-DD. */
  fetched: string
  package: RegistryPackage
}

const MAX_AGE_DAYS = 7
const DAY_MS = 86_400_000

/** The cache holds account names, so it lives outside the repo where a commit can't pick it up. */
export function cachePath(): string {
  const override = process.env.WORMLAB_CACHE
  if (override) return join(override, 'packages.jsonl')
  // An empty variable counts as unset. Otherwise the path would be relative and could land in the repo.
  const home = homedir()
  const base =
    process.platform === 'win32'
      ? (process.env.LOCALAPPDATA || join(home, 'AppData', 'Local'))
      : process.platform === 'darwin'
        ? join(home, 'Library', 'Caches')
        : (process.env.XDG_CACHE_HOME || join(home, '.cache'))
  return join(base, 'wormlab', 'packages.jsonl')
}

export function openCache(file: string, today: string) {
  mkdirSync(dirname(file), { recursive: true })
  const entries = new Map<string, CacheEntry>()
  const text = existsSync(file) ? readFileSync(file, 'utf8') : ''
  const oldest = Date.parse(today) - MAX_AGE_DAYS * DAY_MS
  for (const line of text.split('\n')) {
    const entry = parseEntry(line)
    if (entry && Date.parse(entry.fetched) >= oldest) entries.set(entry.package.name, entry)
  }
  // Drops expired answers and a line cut short by a crash.
  const kept = [...entries.values()].map((entry) => `${JSON.stringify(entry)}\n`).join('')
  if (kept !== text) {
    writeFileSync(`${file}.new`, kept)
    renameSync(`${file}.new`, file)
  }

  function save(pkg: RegistryPackage): void {
    const entry: CacheEntry = { fetched: today, package: pkg }
    appendFileSync(file, `${JSON.stringify(entry)}\n`)
    entries.set(pkg.name, entry)
  }

  return { entries, save }
}

function parseEntry(line: string): CacheEntry | undefined {
  if (line === '') return undefined
  try {
    return JSON.parse(line) as CacheEntry
  } catch {
    // Half a line from an interrupted run. The package is fetched again.
    return undefined
  }
}
