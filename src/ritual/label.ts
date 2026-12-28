/** The price text on a reward. */

import { convert, type Currency, formatAmount, formatValue, type PriceBook, UNIT_SHORT } from '../core/prices'
import type { Reward } from './rewards'

export interface Label {
  text: string
  kind: 'text' | 'rich' | 'guess' | 'dim'
}

/** Prices this close together are shown as one. */
const SAME = 1.15

export function label(r: Pick<Reward, 'items' | 'count' | 'each'>, book: PriceBook, currency: Currency): Label {
  if (!r.items.length) return { text: '?', kind: 'dim' }
  const range = book.range(r.items)
  if (!range) return { text: '–', kind: 'dim' }
  const end = r.each ? ' each' : ''
  const min = range.min * r.count
  const max = range.max * r.count
  if (max > min * SAME) {
    const lo = convert(book, min, currency)
    const hi = convert(book, max, currency)
    const from = lo.unit === hi.unit ? formatAmount(lo.amount) : formatValue(book, min, currency)
    return { text: `${from}–${formatAmount(hi.amount)} ${UNIT_SHORT[hi.unit]}${end}`, kind: 'guess' }
  }
  const rich = !!book.rates.divine && min >= book.rates.divine
  return { text: formatValue(book, min, currency) + end, kind: rich ? 'rich' : 'text' }
}
