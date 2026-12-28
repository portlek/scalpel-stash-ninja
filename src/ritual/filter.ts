/** The game's "apply the item filter to the Ritual window" option. With it on,
 *  rewards the filter hides are greyed out, and their icons cannot be
 *  recognised, so they get no price. PoE2 has no button for it: it is only in
 *  the game's config file. */

import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'

export const RITUAL_FILTER_KEY = 'apply_item_filter_to_ritual'
export const RITUAL_FILTER_SECTION = '[UI]'

/** 'unknown': the config file was not found or has no such line. */
export type RitualFilter = 'on' | 'off' | 'unknown'

export function parseRitualFilter(ini: string): RitualFilter {
  const value = new RegExp(`^[ \\t]*${RITUAL_FILTER_KEY}[ \\t]*=[ \\t]*(\\w+)`, 'im').exec(ini)?.[1].toLowerCase()
  if (value === 'true') return 'on'
  return value === 'false' ? 'off' : 'unknown'
}

/** Read from the config file each time: the game rewrites it when it exits. */
export async function readRitualFilter(ctx: ScalpelPluginContext): Promise<{ state: RitualFilter; path?: string }> {
  try {
    const { content, path } = await ctx.gameConfig.read()
    return { state: parseRitualFilter(content), path }
  } catch {
    return { state: 'unknown' }
  }
}
