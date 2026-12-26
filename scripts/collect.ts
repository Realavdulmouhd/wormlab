import { npmTopDownloads } from 'npm-high-impact'
import { cachePath, openCache } from './cache.ts'
import { createRegistry, RegistryAskedToStop } from './registry.ts'

const AT_ONCE = 8
const PROGRESS_EVERY = 2000

const registry = createRegistry({
  baseUrl: 'https://registry.npmjs.org',
  spacingMs: 20,
  retryPauseMs: 2000,
  defaultSlowDownMs: 60_000,
})
const file = cachePath()
const cache = openCache(file, new Date().toISOString().slice(0, 10))
const waiting = npmTopDownloads.filter((name) => !cache.entries.has(name))
const failures = new Map<string, string[]>()
let answered = 0

console.log(`${npmTopDownloads.length} packages on the list, ${npmTopDownloads.length - waiting.length} already saved.`)

async function work(): Promise<void> {
  for (let name = waiting.shift(); name !== undefined; name = waiting.shift()) {
    const answer = await registry.fetchLatest(name)
    if (answer.ok) cache.save(answer.package)
    else failures.set(answer.reason, [...(failures.get(answer.reason) ?? []), name])
    answered += 1
    if (answered % PROGRESS_EVERY === 0) console.log(`${answered} answered, ${waiting.length} to go`)
  }
}

try {
  await Promise.all(Array.from({ length: AT_ONCE }, work))
} catch (error) {
  if (!(error instanceof RegistryAskedToStop)) throw error
  console.error(error.message)
  process.exit(1)
}

const failed = [...failures.values()].reduce((sum, names) => sum + names.length, 0)
console.log(`Saved ${cache.entries.size} packages in ${file}`)
console.log(`Failed: ${failed}`)
for (const [reason, names] of [...failures].sort(([a], [b]) => a.localeCompare(b))) {
  console.log(`  ${reason}: ${names.length} (${names.sort().slice(0, 10).join(', ')})`)
}
