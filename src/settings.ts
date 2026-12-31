import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { CURRENCIES, type Currency } from './core/prices'
import { type BoxName, type Spot, type Spots, validSpots } from './core/spot'

/** The order of the flips: `best` is by profit times volume. */
export const FLIP_SORTS = ['best', 'profit', 'volume'] as const
export type FlipSort = (typeof FLIP_SORTS)[number]

/** The settings, each stored under its own name. */
export interface Config {
  /** The currency prices are shown in. */
  currency: Currency
  /** Close the overlay when clicking anywhere in the game. Scalpel takes this
   *  for the whole overlay, so it cannot differ between the windows. */
  dismissOnClick: boolean
  /** Where the boxes were dragged to; the others are where they fit best. */
  boxSpots: Spots

  // Stash and inventory
  /** Cells whose stack is worth less than this many exalted orbs get no label. */
  minLabel: number
  /** Mark items that were not recognised with a "?", those without a price with a "–". */
  showUnknown: boolean
  /** The tab total and most valuable stacks, beside the stash. */
  showSummary: boolean
  /** Price the inventory too, with its own total. */
  inventory: boolean

  // Runeshape Combinations
  /** Also show the price of one item for stacks ("6x ..."). */
  showUnit: boolean
  /** Mark the most valuable reward in green. */
  highlightBest: boolean

  // Currency Exchange
  /** Set with a click on a column of the list. */
  flipSort: FlipSort
}

export const DEFAULT_CONFIG: Config = {
  currency: 'auto',
  dismissOnClick: true,
  boxSpots: {},
  minLabel: 0,
  showUnknown: true,
  showSummary: true,
  inventory: true,
  showUnit: true,
  highlightBest: true,
  flipSort: 'best',
}

const KEYS = Object.keys(DEFAULT_CONFIG) as (keyof Config)[]

function valid(key: keyof Config, v: unknown): boolean {
  if (key === 'currency') return CURRENCIES.includes(v as Currency)
  if (key === 'flipSort') return FLIP_SORTS.includes(v as FlipSort)
  if (key === 'boxSpots') return validSpots(v)
  if (key === 'minLabel') return typeof v === 'number' && Number.isFinite(v) && v >= 0
  return typeof v === 'boolean'
}

/** `raw` with the defaults for missing or invalid values. */
export function cleanConfig(raw: Partial<Record<keyof Config, unknown>>): Config {
  return Object.fromEntries(KEYS.map((k) => [k, valid(k, raw[k]) ? raw[k] : DEFAULT_CONFIG[k]])) as unknown as Config
}

export async function loadConfig(ctx: ScalpelPluginContext): Promise<Config> {
  const stored = await Promise.all(KEYS.map(async (k) => [k, await ctx.storage.get<unknown>(k).catch(() => null)] as const))
  return cleanConfig(Object.fromEntries(stored))
}

export async function saveConfig(ctx: ScalpelPluginContext, change: Partial<Config>): Promise<void> {
  await Promise.all(Object.entries(change).map(([k, v]) => ctx.storage.set(k, v)))
}

/** Keeps where a box was dragged to, for this reading and the next ones. */
export function moveBox(ctx: ScalpelPluginContext, cfg: Config, name: BoxName, to: Spot): void {
  cfg.boxSpots = { ...cfg.boxSpots, [name]: to }
  void saveConfig(ctx, { boxSpots: cfg.boxSpots }).catch((e) => ctx.log('stash ninja: place of the box not saved', e))
}
