import { ASSUMPTIONS } from '../model/assumptions.ts'
import type { Defense } from '../model/outbreak.ts'

const grouped = new Intl.NumberFormat('en-US')

export function count(amount: number): string {
  return grouped.format(amount)
}

export function counted(amount: number, one: string, many: string): string {
  return `${grouped.format(amount)} ${amount === 1 ? one : many}`
}

export function hours(minutes: number): string {
  return counted(minutes / 60, 'hour', 'hours')
}

export function percent(share: number): string {
  return `${Math.round(share * 100)}%`
}

export const DEFENSE_WORDS: Record<Defense, { name: string; rule: string }> = {
  waiting: { name: 'Waiting period', rule: `Install nothing published in the last ${hours(ASSUMPTIONS.waitingPeriodMinutes)}.` },
  lockfiles: { name: 'Lockfiles', rule: 'Install the exact versions written down earlier.' },
  trusted: { name: 'Trusted publishing only', rule: "A stolen token can't publish. Only the build can." },
  scripts: { name: 'Install scripts off', rule: "New code can't run just by being installed." },
}

export function listDefenses(defenses: readonly Defense[]): string {
  if (defenses.length === 0) return 'no defenses'
  return new Intl.ListFormat('en-US').format(defenses.map((defense) => DEFENSE_WORDS[defense].name.toLowerCase()))
}
