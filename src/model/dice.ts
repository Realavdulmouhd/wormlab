const DRAW_CODES = {
  startAccount: 1,
  installPhase: 2,
  installer: 3,
  theft: 4,
  publishOrder: 5,
  usesWaiting: 6,
  usesLockfiles: 7,
  usesTrusted: 8,
  usesScripts: 9,
  lockfileRefresh: 10,
} as const

export type Draw = keyof typeof DRAW_CODES

/** Returns a number from 0 up to, not including, 1. */
export type Roll = (draw: Draw, item: number) => number

/**
 * Each question about each package has its own fixed answer for a seed, instead of
 * the next number from a shared stream. Switching a defense on then changes only
 * what that defense touches, so two runs with one seed can be compared.
 */
export function drawsFor(seed: number): Roll {
  const seedHash = scramble(seed | 0)
  return (draw, item) => scramble(scramble(seedHash ^ Math.imul(DRAW_CODES[draw], 0x9e3779b1)) + item) / 2 ** 32
}

/** The 32-bit finalizer of MurmurHash3, which its author placed in the public domain. */
function scramble(value: number): number {
  let hash = value ^ (value >>> 16)
  hash = Math.imul(hash, 0x85ebca6b)
  hash ^= hash >>> 13
  hash = Math.imul(hash, 0xc2b2ae35)
  return (hash ^ (hash >>> 16)) >>> 0
}
