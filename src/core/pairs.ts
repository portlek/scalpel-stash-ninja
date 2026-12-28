/**
 * What an item trades for against each currency, from poe.ninja's exchange details.
 *
 * The host's price snapshot has no trade volume, and poe.ninja sends no CORS
 * headers, so a plugin cannot fetch it itself. Scalpel's renderer bridge has
 * `window.api.exchangeDetails(name)` (behind Price Check's market panel),
 * which the published SDK does not type: it fetches the item's details for
 * the league selected in Scalpel and caches them for 10 minutes. When it is
 * missing or fails, 'auto' falls back to its plain rule.
 */

import { type Unit, UNIT_SHORT } from './prices'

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

/** Lookups under way at once: a page of the Currency Exchange has some forty items. */
const AT_ONCE = 8

/** Looks up the pairs of each poe.ninja name and gives them to `got` as they
 *  come: null where they are unknown. No more are asked for once `wanted` says no. */
export async function lookUpPairs(names: Iterable<string>, got: (name: string, pairs: Pair[] | null) => void, wanted: () => boolean = () => true): Promise<void> {
  const api = detailsApi()
  const left = [...new Set(names)]
  const work = async () => {
    for (let name = left.shift(); name !== undefined && wanted(); name = left.shift()) {
      const d = api ? await withTimeout(api.exchangeDetails(name).catch(() => null), 5000) : null
      got(name, d?.pairs ?? null)
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, work))
}

/** The busiest pair of each poe.ninja name, or null where it is unknown. */
export async function busiestPairs(names: Iterable<string>): Promise<Map<string, (Pair & { currency: Unit }) | null>> {
  const out = new Map<string, (Pair & { currency: Unit }) | null>()
  await lookUpPairs(names, (name, pairs) => out.set(name, pairs && busiestPair(pairs)))
  return out
}
