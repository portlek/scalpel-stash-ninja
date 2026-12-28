/** The list of rewards by value, for the box beside the Ritual window. */

import type { ItemRef } from '../core/icons'
import type { PriceBook } from '../core/prices'
import type { Reward } from './rewards'

/** Of the items a reward can be, the ones to take it for: those with a price,
 *  if any. An item nobody trades is hardly ever the one that is offered, so it
 *  casts no doubt on a priced one that looks the same when greyed out. */
function likely(items: readonly ItemRef[], book: PriceBook): ItemRef[] {
  const priced = items.filter((i) => book.value(i) !== null)
  return priced.length ? priced : [...items]
}

export interface SummaryRow {
  /** The item, or the ones it can be ("A / B"). */
  name: string
  /** How many of it there are, over all its rewards. */
  count: number
  /** Their lowest price together, in the book's base currency. */
  value: number
  /** It can also be an item of another price: `value` is the lowest. */
  guess: boolean
  /** None of them can be bought: too little tribute left (or filtered). */
  grey: boolean
  rewards: Reward[]
}

export interface Summary {
  total: number
  /** Most valuable first. */
  rows: SummaryRow[]
  /** Recognised, but without a price. */
  unpriced: number
  unknown: number
}

export function summarize(rewards: Reward[], book: PriceBook): Summary {
  const rows = new Map<string, SummaryRow>()
  let unpriced = 0
  let unknown = 0
  for (const r of rewards) {
    const range = book.range(r.items)
    if (!range) {
      if (r.items.length) unpriced++
      else unknown++
      continue
    }
    const name = [...new Set(likely(r.items, book).map((i) => i.name))].join(' / ')
    // Rewards of one item that differ in being greyed out are listed apart.
    const key = `${name}|${r.grey}`
    const guess = r.each || range.max > range.min
    const row = rows.get(key) ?? { name, count: 0, value: 0, guess: false, grey: r.grey, rewards: [] }
    row.count += r.count
    row.guess ||= guess
    row.value += range.min * r.count
    row.rewards.push(r)
    rows.set(key, row)
  }
  const sorted = [...rows.values()].sort((a, b) => b.value - a.value)
  return { total: sorted.reduce((s, r) => s + r.value, 0), rows: sorted, unpriced, unknown }
}
