/**
 * What an item trades for against each currency, and what is between them: an
 * item bought for exalted orbs and sold for divines can come out ahead, for
 * the markets of one item do not agree. The rates are poe.ninja's averages of
 * trades that took place, not offers: the game publishes no live ones. So this
 * is no money for the taking: at the average rate an order waits in line, and
 * in the exalted market, the cheapest, there are far more buyers than sellers.
 */

import type { Pair } from '../core/pairs'
import { formatAmount, type PriceBook, type Unit, UNIT_SHORT } from '../core/prices'

export interface Quote {
  unit: Unit
  /** How many of `unit` one item goes for. */
  amount: number
  /** The same in the book's base currency. */
  value: number
  /** Worth of the trades in an hour, in divines. */
  volume: number
}

export interface Flip {
  buy: Quote
  sell: Quote
  /** What is left over, as a part of what was paid. */
  margin: number
  /** Divines per hour in the slower of the two markets. */
  volume: number
}

/** In a market with less than this many divines an hour a few odd trades make
 *  the rate: Greater Essence of Battle once went for 0.15 exalted there, and
 *  for 9 in the others. */
const MIN_VOLUME = 5

function quotes(pairs: readonly Pair[], book: PriceBook): Quote[] {
  return pairs.flatMap((p) => {
    const unit = p.currency as Unit
    const rate = unit in UNIT_SHORT ? book.rates[unit] : undefined
    return rate && p.rate > 0 && p.volumePerHour >= MIN_VOLUME ? [{ unit, amount: p.rate, value: p.rate * rate, volume: p.volumePerHour }] : []
  })
}

/** The best way to buy an item for one currency and sell it for another; null
 *  when less than two of its markets are busy. */
export function bestFlip(pairs: readonly Pair[], book: PriceBook): Flip | null {
  const sorted = quotes(pairs, book).sort((a, b) => a.value - b.value)
  if (sorted.length < 2) return null
  const buy = sorted[0]
  const sell = sorted[sorted.length - 1]
  return { buy, sell, margin: sell.value / buy.value - 1, volume: Math.min(buy.volume, sell.volume) }
}

/** With three digits below 0.1 too: "0.047 div", for what sells by the dozen. */
export const amountText = ({ amount }: Quote) => (amount < 0.1 ? String(Number(amount.toPrecision(2))) : formatAmount(amount))
export const quoteText = (q: Quote) => `${amountText(q)} ${UNIT_SHORT[q.unit]}`
export const flipText = (f: Flip) => `${quoteText(f.buy)} → ${quoteText(f.sell)}`
export const marginText = (margin: number) => `+${Math.round(margin * 100)}%`
