/** The game's display settings that change what a capture looks like, for the
 *  log of the last reading: a bug report then answers "is HDR on?" by itself. */

import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'

/** Nothing else of the config file is kept: it holds the login too. */
const WANTED = /^(hdr\w*|scene_brightness|resolution_width|resolution_height|upscale|upscale_quality|use_dynamic_resolution)$/

export function displaySettings(ini: string): string[] {
  let section = ''
  return ini.split(/\r?\n/).flatMap((line) => {
    const head = /^\s*\[(.+)\]/.exec(line)
    if (head) section = head[1]
    const m = /^\s*(\w+)\s*=\s*([\w.+-]{1,24})\s*$/.exec(line)
    return section === 'DISPLAY' && m && WANTED.test(m[1]) ? [`${m[1]}=${m[2]}`] : []
  })
}

export async function gameSettingsLine(ctx: ScalpelPluginContext): Promise<string> {
  try {
    const found = displaySettings((await ctx.gameConfig.read()).content)
    return `game settings as last saved: ${found.join(', ') || 'none found'}`
  } catch {
    return 'game settings: config file not found'
  }
}
