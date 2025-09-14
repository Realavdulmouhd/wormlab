import { setTimeout as sleep } from 'node:timers/promises'

export interface RegistryPackage {
  name: string
  version: string
  dependencies: Record<string, string>
  /** The package runs its own preinstall, install or postinstall script today. */
  installScript: boolean
  /** The latest version was published by a CI job the registry trusts, not with a token. */
  trustedPublisher: boolean
  maintainers: string[]
}

type FetchResult = { ok: true; package: RegistryPackage } | { ok: false; reason: string }

interface RegistryOptions {
  baseUrl: string
  /** Shortest gap between the starts of two requests. */
  spacingMs: number
  retryPauseMs: number
  /** Used when the registry says slow down without saying for how long. */
  defaultSlowDownMs: number
}

const USER_AGENT = 'wormlab/0.1.0 (package graph simulator; reads latest documents only)'
const TRIES = 3
const SLOW_DOWNS_BEFORE_STOP = 3
const LONGEST_WAIT_MS = 600_000
const REQUEST_TIMEOUT_MS = 30_000

export class RegistryAskedToStop extends Error {
  constructor() {
    super(
      'The registry asked to slow down more than once, or for a long time, so collection stopped. ' +
        'Saved answers are kept. Wait an hour and run the same command to resume.',
    )
  }
}

export function createRegistry(options: RegistryOptions) {
  let nextStart = 0
  let slowDowns = 0
  let stopped = false

  async function waitForTurn(): Promise<void> {
    for (;;) {
      const wait = nextStart - Date.now()
      if (wait <= 0) break
      await sleep(wait)
    }
    nextStart = Date.now() + options.spacingMs
  }

  async function fetchLatest(name: string): Promise<FetchResult> {
    const url = `${options.baseUrl}/${name.replace('/', '%2F')}/latest`
    let reason = ''
    let tries = 0
    while (tries < TRIES) {
      await waitForTurn()
      if (stopped) throw new RegistryAskedToStop()
      const slowDownsBefore = slowDowns
      let response: Response
      let body: string
      try {
        response = await fetch(url, {
          headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        })
        body = await response.text()
      } catch (error) {
        reason = error instanceof Error ? `network: ${error.message}` : 'network error'
        tries += 1
        await sleep(options.retryPauseMs)
        continue
      }
      const retryAfter = response.headers.get('retry-after')
      if (response.status === 429 || (response.status === 503 && retryAfter !== null)) {
        // Several requests are out at once. Those sent before a pause began are part of the same warning.
        if (slowDownsBefore === slowDowns) slowDown(slowDownMs(retryAfter))
        continue
      }
      if (response.ok) return readPackage(name, body)
      reason = `HTTP ${response.status}`
      if (response.status < 500) break
      tries += 1
      await sleep(options.retryPauseMs)
    }
    return { ok: false, reason }
  }

  function slowDown(wait: number): void {
    slowDowns += 1
    if (slowDowns >= SLOW_DOWNS_BEFORE_STOP || wait > LONGEST_WAIT_MS) stopped = true
    else nextStart = Math.max(nextStart, Date.now() + wait)
  }

  function slowDownMs(retryAfter: string | null): number {
    if (retryAfter === null) return options.defaultSlowDownMs
    const seconds = Number(retryAfter)
    const wait = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(retryAfter) - Date.now()
    return Number.isNaN(wait) ? options.defaultSlowDownMs : Math.max(0, wait)
  }

  return { fetchLatest }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readPackage(wanted: string, body: string): FetchResult {
  let document: unknown
  try {
    document = JSON.parse(body)
  } catch {
    return { ok: false, reason: 'answer is not JSON' }
  }
  if (!isRecord(document) || typeof document.name !== 'string' || typeof document.version !== 'string') {
    return { ok: false, reason: 'answer has no name and version' }
  }
  if (document.name !== wanted) return { ok: false, reason: 'answer is for another package' }
  const dependencies: Record<string, string> = {}
  if (isRecord(document.dependencies)) {
    for (const [name, range] of Object.entries(document.dependencies)) {
      if (typeof range === 'string') dependencies[name] = range
    }
  }
  const scripts = isRecord(document.scripts) ? document.scripts : {}
  const maintainers = Array.isArray(document.maintainers) ? document.maintainers : []
  return {
    ok: true,
    package: {
      name: document.name,
      version: document.version,
      dependencies,
      installScript: ['preinstall', 'install', 'postinstall'].some((step) => typeof scripts[step] === 'string'),
      trustedPublisher: isRecord(document._npmUser) && isRecord(document._npmUser.trustedPublisher),
      maintainers: maintainers.flatMap((entry) => (isRecord(entry) && typeof entry.name === 'string' ? [entry.name] : [])),
    },
  }
}
