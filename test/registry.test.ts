import assert from 'node:assert/strict'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { test, type TestContext } from 'node:test'
import { createRegistry, RegistryAskedToStop } from '../scripts/registry.ts'

type Handler = (request: IncomingMessage, response: ServerResponse) => void

async function serve(t: TestContext, handler: Handler): Promise<string> {
  const server = createServer(handler)
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  t.after(() => server.close())
  const address = server.address()
  assert.ok(address !== null && typeof address === 'object')
  return `http://127.0.0.1:${address.port}`
}

const chalk = {
  name: 'chalk',
  version: '6.0.1',
  dependencies: { 'ansi-styles': '^6.0.0' },
  scripts: { test: 'ava', postinstall: 'node setup.js' },
  maintainers: [{ name: 'someone', email: 'someone@example.com' }],
  _npmUser: { name: 'GitHub Actions', trustedPublisher: { id: 'github' } },
}

const quick = { spacingMs: 0, retryPauseMs: 1, defaultSlowDownMs: 1 }

test('keeps the fields the graph needs and drops email addresses', async (t) => {
  const baseUrl = await serve(t, (_, response) => response.end(JSON.stringify(chalk)))
  const result = await createRegistry({ baseUrl, ...quick }).fetchLatest('chalk')
  assert.deepEqual(result, {
    ok: true,
    package: {
      name: 'chalk',
      version: '6.0.1',
      dependencies: { 'ansi-styles': '^6.0.0' },
      installScript: true,
      trustedPublisher: true,
      maintainers: ['someone'],
    },
  })
})

test('identifies itself and escapes the slash in a scoped name', async (t) => {
  let seen: { url: string | undefined; agent: string | undefined } | undefined
  const baseUrl = await serve(t, (request, response) => {
    seen = { url: request.url, agent: request.headers['user-agent'] }
    response.end(JSON.stringify({ name: '@types/node', version: '1.0.0' }))
  })
  await createRegistry({ baseUrl, ...quick }).fetchLatest('@types/node')
  assert.equal(seen?.url, '/@types%2Fnode/latest')
  assert.match(seen?.agent ?? '', /^wormlab\//)
})

test('waits as long as Retry-After asks, then carries on', async (t) => {
  let calls = 0
  const baseUrl = await serve(t, (_, response) => {
    calls += 1
    if (calls === 1) response.writeHead(429, { 'retry-after': '1' }).end()
    else response.end(JSON.stringify(chalk))
  })
  const started = performance.now()
  const result = await createRegistry({ baseUrl, ...quick }).fetchLatest('chalk')
  assert.equal(result.ok, true)
  assert.ok(performance.now() - started >= 990)
})

test('stops for good when the registry keeps saying slow down', async (t) => {
  const baseUrl = await serve(t, (_, response) => response.writeHead(429).end())
  await assert.rejects(createRegistry({ baseUrl, ...quick }).fetchLatest('chalk'), RegistryAskedToStop)
})

test('reports a missing package without retrying it', async (t) => {
  let calls = 0
  const baseUrl = await serve(t, (_, response) => {
    calls += 1
    response.writeHead(404).end()
  })
  const result = await createRegistry({ baseUrl, ...quick }).fetchLatest('gone')
  assert.deepEqual(result, { ok: false, reason: 'HTTP 404' })
  assert.equal(calls, 1)
})

test('retries a server error and gives up with the status', async (t) => {
  let calls = 0
  const baseUrl = await serve(t, (_, response) => {
    calls += 1
    response.writeHead(500).end()
  })
  const result = await createRegistry({ baseUrl, ...quick }).fetchLatest('chalk')
  assert.deepEqual(result, { ok: false, reason: 'HTTP 500' })
  assert.equal(calls, 3)
})

test('reports an answer that is not a package document', async (t) => {
  const baseUrl = await serve(t, (_, response) => response.end('"hello"'))
  const result = await createRegistry({ baseUrl, ...quick }).fetchLatest('chalk')
  assert.deepEqual(result, { ok: false, reason: 'answer has no name and version' })
})

test('answers already on their way when the registry says slow down count once', async (t) => {
  let throttled = true
  setTimeout(() => (throttled = false), 60)
  const baseUrl = await serve(t, (_, response) => {
    if (throttled) response.writeHead(429).end()
    else response.end(JSON.stringify(chalk))
  })
  const registry = createRegistry({ baseUrl, ...quick, defaultSlowDownMs: 100 })
  const results = await Promise.all(Array.from({ length: 8 }, () => registry.fetchLatest('chalk')))
  assert.ok(results.every((result) => result.ok))
})

test('treats a busy server that names a wait like a request to slow down', async (t) => {
  let calls = 0
  const baseUrl = await serve(t, (_, response) => {
    calls += 1
    if (calls === 1) response.writeHead(503, { 'retry-after': '1' }).end()
    else response.end(JSON.stringify(chalk))
  })
  const started = performance.now()
  assert.equal((await createRegistry({ baseUrl, ...quick }).fetchLatest('chalk')).ok, true)
  assert.ok(performance.now() - started >= 990)
})

test('stops at once when the registry asks for a very long wait', async (t) => {
  const baseUrl = await serve(t, (_, response) => response.writeHead(429, { 'retry-after': '3000000' }).end())
  const started = performance.now()
  await assert.rejects(createRegistry({ baseUrl, ...quick }).fetchLatest('chalk'), RegistryAskedToStop)
  assert.ok(performance.now() - started < 1000)
})

test('refuses an answer about another package, so it cannot replace that one', async (t) => {
  const baseUrl = await serve(t, (_, response) => response.end(JSON.stringify(chalk)))
  const result = await createRegistry({ baseUrl, ...quick }).fetchLatest('keyv')
  assert.deepEqual(result, { ok: false, reason: 'answer is for another package' })
})

test('leaves the chosen gap between request starts, however many wait', async (t) => {
  const starts: number[] = []
  t.mock.method(globalThis, 'fetch', async () => {
    starts.push(Date.now())
    return new Response(JSON.stringify(chalk))
  })
  const registry = createRegistry({ baseUrl: 'http://registry.test', ...quick, spacingMs: 40 })
  const began = Date.now()
  await Promise.all(Array.from({ length: 5 }, () => registry.fetchLatest('chalk')))
  // Counted from one fixed moment, because a late time stamp would make the gap after it look short.
  const early = [0, 40, 80, 120, 160].filter((earliest, index) => starts[index]! - began < earliest)
  assert.equal(starts.length, 5)
  assert.deepEqual(early, [])
})
