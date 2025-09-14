import semver from 'semver'
import type { GraphFile } from '../src/model/graph.ts'

const KNOWN_KEYS: Record<keyof GraphFile, true> = {
  format: true,
  id: true,
  collected: true,
  names: true,
  versions: true,
  installScript: true,
  trustedPublisher: true,
  ranges: true,
  linkCounts: true,
  linkTargets: true,
  linkRanges: true,
  linkFlags: true,
  accounts: true,
  x: true,
  y: true,
}

/**
 * Lists the usernames that appear anywhere in a graph file except inside its package
 * names, versions and ranges. Publishers choose those in public, and any of them can match a
 * username: "@someone/tool", or the release tag in "1.0.0-electron".
 */
export function findUsernames(file: object, usernames: Iterable<string>): string[] {
  const known = new Set(usernames)
  const found = new Set<string>()

  function checkText(text: string): void {
    if (known.has(text)) found.add(text)
    for (const word of text.split(/[^A-Za-z0-9._~-]+/)) if (known.has(word)) found.add(word)
  }

  function walk(value: unknown): void {
    if (typeof value === 'string') {
      // A range such as "2" is also a possible username, and it's only ever a range here.
      if (semver.validRange(value) === null) checkText(value)
    } else if (Array.isArray(value)) {
      value.forEach(walk)
    } else if (typeof value === 'object' && value !== null) {
      for (const [key, inner] of Object.entries(value)) {
        if (!(key in KNOWN_KEYS)) checkText(key)
        walk(inner)
      }
    }
  }

  for (const [key, value] of Object.entries(file)) {
    if (!(key in KNOWN_KEYS)) checkText(key)
    if (key !== 'names' && key !== 'id' && key !== 'collected') walk(value)
  }
  return [...found].sort()
}
