/** poe.ninja prices from the host's snapshot, and showing them in a chosen currency. */

import type { PriceEntry } from '@scalpelpoe/plugin-sdk'

export const CURRENCIES = ['auto', 'exalted', 'chaos', 'divine'] as const
export type Currency = (typeof CURRENCIES)[number]
export type Unit = Exclude<Currency, 'auto'>

export const CURRENCY_LABEL: Record<Currency, string> = {
  auto: 'Auto (divines from one divine up, else exalted orbs)',
  exalted: 'Exalted Orb',
  chaos: 'Chaos Orb',
  divine: 'Divine Orb',
}

export const UNIT_SHORT: Record<Unit, string> = { exalted: 'ex', chaos: 'c', divine: 'div' }

const UNIT_NAME: Record<Unit, string> = { exalted: 'Exalted Orb', chaos: 'Chaos Orb', divine: 'Divine Orb' }

export interface PriceBook {
  /** The snapshot's base currency: exalted on PoE2 (Scalpel's `chaosValue`
   *  holds exalted orbs there), chaos on PoE1. */
  base: Unit
  /** Base-currency value of one of each unit, when the snapshot has it. */
  rates: Partial<Record<Unit, number>>
  /** Base-currency value of one item, by exact poe.ninja name. */
  value(name: string): number | null
  size: number
}

export function priceBook(entries: readonly PriceEntry[], poeVersion: 1 | 2): PriceBook {
  const base: Unit = poeVersion === 2 ? 'exalted' : 'chaos'
  // One price per name: the currency entry wins (the host lists the core
  // currencies there), then the first one seen.
  const byName = new Map<string, { value: number; currency: boolean }>()
  for (const e of entries) {
    if (!(e.chaosValue > 0)) continue
    const currency = e.category === 'currency'
    const had = byName.get(e.name)
    if (!had || (currency && !had.currency)) byName.set(e.name, { value: e.chaosValue, currency })
  }
  const rates: Partial<Record<Unit, number>> = { [base]: 1 }
  for (const u of Object.keys(UNIT_NAME) as Unit[]) {
    if (u === base) continue
    const v = byName.get(UNIT_NAME[u])?.value
    if (v) rates[u] = v
  }
  return { base, rates, value: (name) => byName.get(name)?.value ?? null, size: byName.size }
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
