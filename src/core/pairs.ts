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

/** Looks up the pairs of poe.ninja names, each once, and gives them to `got` as
 *  they come: null where they are unknown. No more are asked for once `wanted`
 *  says no. */
export class PairLookup {
  private readonly api = detailsApi()
  private readonly seen = new Set<string>()
  private readonly left: string[] = []
  private readonly workers = new Set<Promise<void>>()

  constructor(
    private readonly got: (name: string, pairs: Pair[] | null) => void,
    private readonly wanted: () => boolean = () => true,
  ) {}

  add(name: string): void {
    if (this.seen.has(name)) return
    this.seen.add(name)
    this.left.push(name)
    if (this.workers.size >= AT_ONCE) return
    const worker = this.work().finally(() => this.workers.delete(worker))
    this.workers.add(worker)
    worker.catch(() => undefined) // `done` tells of it
  }

  /** Resolves once all names added are looked up. */
  async done(): Promise<void> {
    while (this.workers.size) await Promise.all(this.workers)
  }

  private async work(): Promise<void> {
    for (let name = this.left.shift(); name !== undefined && this.wanted(); name = this.left.shift()) {
      const d = this.api ? await withTimeout(this.api.exchangeDetails(name).catch(() => null), 5000) : null
      this.got(name, d?.pairs ?? null)
    }
  }
}
