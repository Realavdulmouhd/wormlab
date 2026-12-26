import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { npmTopDownloads } from 'npm-high-impact'
import { decodeGraph, type GraphFile } from '../src/model/graph.ts'
import { cachePath, openCache } from './cache.ts'
import { encodeGraph } from './encode-graph.ts'
import { findUsernames } from './find-usernames.ts'
import { placePackages } from './layout.ts'

const MAX_COMPRESSED_BYTES = 3_000_000
const graphFile = fileURLToPath(new URL('../public/data/graph.json', import.meta.url))

const cache = openCache(cachePath(), new Date().toISOString().slice(0, 10))
const entries = npmTopDownloads.flatMap((name) => cache.entries.get(name) ?? [])
if (entries.length < npmTopDownloads.length * 0.99) {
  throw new Error(
    `Only ${entries.length} of ${npmTopDownloads.length} packages are saved in ${cachePath()}. Run "npm run collect" first.`,
  )
}
const packages = entries.map((entry) => entry.package)
const newest = entries.reduce((latest, entry) => (entry.fetched > latest ? entry.fetched : latest), '')

const unplaced = encodeGraph(packages, newest)
const file: GraphFile = { ...unplaced, ...placePackages(decodeGraph(unplaced)) }

const leaked = findUsernames(file, packages.flatMap((pkg) => pkg.maintainers))
if (leaked.length > 0) {
  throw new Error(`${leaked.length} npm usernames would end up in the graph file, so it was not written.`)
}
const text = `${JSON.stringify(file)}\n`
const compressed = gzipSync(text).length
if (compressed > MAX_COMPRESSED_BYTES) {
  throw new Error(`The graph file is ${compressed} bytes compressed. The limit is ${MAX_COMPRESSED_BYTES}.`)
}
writeFileSync(graphFile, text)

const largest = file.accounts.reduce((most, owned) => Math.max(most, owned.length), 0)
console.log(`Collected ${newest}, data ID ${file.id}`)
console.log(`${file.names.length} packages, ${file.linkTargets.length} links, ${file.accounts.length} accounts`)
console.log(`Largest account can publish ${largest} packages`)
console.log(`${file.linkFlags.filter((flags) => flags >= 2).length} links let a new patch release in`)
console.log(`${file.trustedPublisher.length} packages had their latest version published by a trusted build`)
console.log(`${file.installScript.length} packages run their own install script`)
console.log(`${compressed} bytes compressed, ${text.length} bytes in full`)
