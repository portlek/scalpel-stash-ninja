/**
 * Which currency an item trades in most, from poe.ninja's exchange details.
 *
 * The host's price snapshot has no trade volume, and poe.ninja sends no CORS
 * headers, so a plugin cannot fetch it itself. Scalpel's renderer bridge has
 * `window.api.exchangeDetails(name)` (behind Price Check's market panel),
 * which the published SDK does not type: it fetches the item's details for
 * the league selected in Scalpel and caches them for 10 minutes. When it is
 * missing or fails, 'auto' falls back to its plain rule.
 */

import { type Unit, UNIT_SHORT } from '../core/prices'

/** One currency pair of an item on poe.ninja's exchange. */
export interface Pair {
  /** poe.ninja's currency id: 'divine', 'exalted', 'chaos'. */
  currency: string
  /** How many of `currency` one item trades for, on this pair alone. */
  rate: number
  volumePerHour: number
}

interface DetailsApi {
  exchangeDetails(name: string): Promise<{ name: string; pairs: Pair[] } | null>
}

function detailsApi(): DetailsApi | null {
  const api = (window as unknown as { api?: Partial<DetailsApi> }).api
  return typeof api?.exchangeDetails === 'function' ? (api as DetailsApi) : null
}

/** The pair with the highest volume among the currencies we can show. */
export function busiestPair(pairs: readonly Pair[]): (Pair & { currency: Unit }) | null {
  let best: (Pair & { currency: Unit }) | null = null
  for (const p of pairs) {
    if (!(p.currency in UNIT_SHORT) || !(p.rate > 0) || !(p.volumePerHour > 0)) continue
    if (!best || p.volumePerHour > best.volumePerHour) best = p as Pair & { currency: Unit }
  }
  return best
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))])
}

/** The busiest pair of each poe.ninja name, or null where it is unknown. */
export async function busiestPairs(names: Iterable<string>): Promise<Map<string, (Pair & { currency: Unit }) | null>> {
  const out = new Map<string, (Pair & { currency: Unit }) | null>()
  const api = detailsApi()
  const list = [...new Set(names)]
  await Promise.all(
    list.map(async (name) => {
      const d = api ? await withTimeout(api.exchangeDetails(name).catch(() => null), 5000) : null
      out.set(name, d ? busiestPair(d.pairs) : null)
    }),
  )
  return out
}
