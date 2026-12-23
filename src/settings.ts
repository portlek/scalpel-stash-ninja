import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { CURRENCIES, type Currency } from './prices'

export const STORAGE_CURRENCY = 'currency'
export const STORAGE_MIN_LABEL = 'minLabel'
export const STORAGE_SHOW_UNKNOWN = 'showUnknown'
export const STORAGE_SHOW_SUMMARY = 'showSummary'
export const STORAGE_INVENTORY = 'inventory'
export const STORAGE_LAST_LOG = 'lastLog'
/** Developer mode: the stash and inventory areas of the last capture. */
export const STORAGE_LAST_FRAME = 'lastFrame'

export interface Config {
  /** The currency prices are shown in. */
  currency: Currency
  /** Cells whose stack is worth less than this many exalted orbs get no label. */
  minLabel: number
  /** Mark cells that hold no recognised exchange item with a "?". */
  showUnknown: boolean
  /** The tab total and most valuable stacks, beside the stash. */
  showSummary: boolean
  /** Price the inventory too, with its own total. */
  inventory: boolean
}

export const DEFAULT_CONFIG: Config = { currency: 'auto', minLabel: 0, showUnknown: false, showSummary: true, inventory: true }

export interface LastLog {
  at: number
  log: string[]
}

/** The stash and inventory areas of the last capture, as the plugin saw them
 *  (developer mode). */
export interface LastFrame {
  at: number
  /** The whole captured frame's size. */
  width: number
  height: number
  /** An image data URL, or missing when the frame was too large to store. */
  image?: string
  skipped?: string
}

/** The stored settings; missing or invalid values fall back to the defaults. */
export async function loadConfig(ctx: ScalpelPluginContext): Promise<Config> {
  const get = (key: string) => ctx.storage.get<unknown>(key).catch(() => null)
  const [currency, minLabel, showUnknown, showSummary, inventory] = await Promise.all([
    get(STORAGE_CURRENCY),
    get(STORAGE_MIN_LABEL),
    get(STORAGE_SHOW_UNKNOWN),
    get(STORAGE_SHOW_SUMMARY),
    get(STORAGE_INVENTORY),
  ])
  return cleanConfig({ currency, minLabel, showUnknown, showSummary, inventory })
}

export function cleanConfig(raw: Partial<Record<keyof Config, unknown>>): Config {
  const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)
  return {
    currency: CURRENCIES.includes(raw.currency as Currency) ? (raw.currency as Currency) : DEFAULT_CONFIG.currency,
    minLabel:
      typeof raw.minLabel === 'number' && Number.isFinite(raw.minLabel) && raw.minLabel >= 0 ? raw.minLabel : DEFAULT_CONFIG.minLabel,
    showUnknown: bool(raw.showUnknown, DEFAULT_CONFIG.showUnknown),
    showSummary: bool(raw.showSummary, DEFAULT_CONFIG.showSummary),
    inventory: bool(raw.inventory, DEFAULT_CONFIG.inventory),
  }
}
