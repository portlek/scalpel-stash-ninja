/** poe.ninja prices from the host's snapshot: looking items up, and showing
 *  their value in a chosen currency. */

import type { PriceEntry, ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import type { ItemRef } from './icons'

export const CURRENCIES = ['auto', 'exalted', 'chaos', 'divine'] as const
export type Currency = (typeof CURRENCIES)[number]
export type Unit = Exclude<Currency, 'auto'>

export const UNIT_SHORT: Record<Unit, string> = { exalted: 'ex', chaos: 'c', divine: 'div' }

export const UNIT_NAME: Record<Unit, string> = { exalted: 'Exalted Orb', chaos: 'Chaos Orb', divine: 'Divine Orb' }

/** Lowest and highest price of the items something can be; equal when it is known. */
export interface PriceRange {
  min: number
  max: number
}

export interface Match {
  /** The poe.ninja name. */
  name: string
  /** Price of one item, in the snapshot's base currency. */
  value: number
}

export interface PriceBook {
  /** The snapshot's base currency: exalted on PoE2 (Scalpel's `chaosValue`
   *  holds exalted orbs there), chaos on PoE1. */
  base: Unit
  /** Base-currency value of one of each unit, when the snapshot has it. */
  rates: Partial<Record<Unit, number>>
  /** Base-currency value of one item, by exact poe.ninja name (and base type
   *  for a unique), or null when it has no price. */
  value(item: string | ItemRef): number | null
  /** The price of something that is one of `items`: their icon is the same.
   *  Null when none of them has a price. */
  range(items: readonly ItemRef[]): PriceRange | null
  /** The priced item an OCR'd name stands for, or null. */
  find(name: string): Match | null
  size: number
}

/** Letters and digits only, lower case: what OCR gets right most often. */
export function normName(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '')
}

/** Edit distance (insertions, deletions, substitutions). */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[b.length]
}

/** The closest of the priced names (by normName) within a tenth of its length,
 *  for OCR slips. No more: an item without a price would show another's
 *  ("Lesser Charging Rune" is 4 letters from "Greater Charging Rune"). Digits
 *  must agree exactly: "(Level 19)" and "(Level 18)" are different items. */
function closest(q: string, names: ReadonlyMap<string, Match>): Match | null {
  const digits = q.replace(/\D/g, '')
  let best: Match | null = null
  let bestD = Infinity
  for (const [k, match] of names) {
    const slips = Math.max(1, Math.floor(k.length / 10))
    if (Math.abs(k.length - q.length) > slips || k.replace(/\D/g, '') !== digits) continue
    const d = levenshtein(q, k)
    if (d <= slips && d < bestD) {
      bestD = d
      best = match
    }
  }
  return best
}

/** `poeVersion` picks the base currency. */
export function priceBook(entries: readonly PriceEntry[], poeVersion: 1 | 2): PriceBook {
  const base: Unit = poeVersion === 2 ? 'exalted' : 'chaos'
  // One price per key: the currency entry wins (the host lists the core
  // currencies there), then the first one seen.
  const index = (keyOf: (e: PriceEntry) => string) => {
    const out = new Map<string, Match & { currency: boolean }>()
    for (const e of entries) {
      const key = keyOf(e)
      if (!(e.chaosValue > 0) || !key) continue
      const currency = e.category === 'currency'
      const had = out.get(key)
      if (!had || (currency && !had.currency)) out.set(key, { name: e.name, value: e.chaosValue, currency })
    }
    return out
  }
  // A unique is priced per base type (the entry's variant): the same unique on
  // a better base can cost ten times as much, so the two are never mixed up.
  const key = (name: string, on = '') => `${name}|${on}`
  const exact = index((e) => key(e.name, e.variant))
  const value = (item: string | ItemRef) => exact.get(typeof item === 'string' ? key(item) : key(item.name, item.base))?.value ?? null

  let names: Map<string, Match> | null = null
  const found = new Map<string, Match | null>()
  const find = (name: string): Match | null => {
    const q = normName(name)
    if (q.length < 3) return null
    names ??= index((e) => normName(e.name))
    let match = found.get(q)
    if (match === undefined) {
      match = names.get(q) ?? closest(q, names)
      found.set(q, match)
    }
    return match && { name: match.name, value: match.value }
  }

  const rates: Partial<Record<Unit, number>> = { [base]: 1 }
  for (const u of Object.keys(UNIT_NAME) as Unit[]) {
    if (u === base) continue
    const v = value(UNIT_NAME[u])
    if (v) rates[u] = v
  }
  return {
    base,
    rates,
    value,
    range(items) {
      const values = items.map(value).filter((v) => v !== null)
      return values.length ? { min: Math.min(...values), max: Math.max(...values) } : null
    },
    find,
    size: exact.size,
  }
}

/** The host's poe.ninja snapshot; fetched now if the host has none yet. */
export async function getSnapshot(ctx: ScalpelPluginContext) {
  const snap = await ctx.prices.getPrices()
  if (snap.prices.length) return snap
  await ctx.prices.refresh().catch(() => undefined)
  return ctx.prices.getPrices()
}

/** `value` (in the book's base currency) in the unit to show. 'auto' shows
 *  divines from one divine up, else the base currency. When the snapshot has
 *  no rate for the unit, the value stays in the base currency. */
export function convert(book: PriceBook, value: number, currency: Currency): { amount: number; unit: Unit } {
  let unit: Unit = currency === 'auto' ? book.base : currency
  if (currency === 'auto' && book.rates.divine && value >= book.rates.divine) unit = 'divine'
  const rate = book.rates[unit]
  if (!rate) return { amount: value, unit: book.base }
  return { amount: value / rate, unit }
}

/** "35", "5.8", "0.42", "1.2k". */
export function formatAmount(n: number): string {
  if (n >= 10000) return `${(n / 1000).toFixed(0)}k`
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`
  if (n >= 100) return n.toFixed(0)
  if (n >= 10) return n.toFixed(1).replace(/\.0$/, '')
  if (n >= 0.01) return n.toFixed(2).replace(/\.?0+$/, '')
  return n > 0 ? '<0.01' : '0'
}

export function formatValue(book: PriceBook, value: number, currency: Currency): string {
  const { amount, unit } = convert(book, value, currency)
  return `${formatAmount(amount)} ${UNIT_SHORT[unit]}`
}
