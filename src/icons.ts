/**
 * The icon signatures the plugin matches against. The bundled icons.json is
 * replaced by a newer build from the repository when there is one: a
 * scheduled workflow rebuilds icons.json every day, so the items of a new
 * league are recognised without a plugin release. GitHub's raw file host is
 * the one source of these a renderer can read (it sends CORS headers;
 * poe.ninja, the trade site and the PoE CDN do not).
 */

import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import bundled from './data/icons.json'
import { type IconFile, type IconGroup, loadIcons } from './identify'
import { SIG } from './signature'

/** The latest build of icons.json. */
export const REMOTE_ICONS = 'https://raw.githubusercontent.com/portlek/scalpel-stash-ninja/master/src/data/icons.json'
/** The downloaded icons.json, kept between runs. */
export const STORAGE_ICONS = 'icons'
/** How often to look for a newer build. */
const CHECK_EVERY = 6 * 60 * 60 * 1000

interface StoredIcons {
  checkedAt: number
  file: IconFile | null
}

let file = bundled as IconFile
let groups = loadIcons(file)
let checking: Promise<void> | null = null

export function currentIcons(): { file: IconFile; groups: IconGroup[] } {
  return { file, groups }
}

/** Whether `f` is an icons.json this version of the plugin can match with. */
export function usable(f: unknown): f is IconFile {
  const v = f as Partial<IconFile> | null
  return (
    !!v &&
    v.version === (bundled as IconFile).version &&
    v.size === SIG &&
    typeof v.builtAt === 'string' &&
    Array.isArray(v.groups) &&
    v.groups.length > 0 &&
    v.groups.every((g) => Array.isArray(g.names) && typeof g.sig === 'string' && g.w >= 1 && g.h >= 1)
  )
}

/** `f` when it was built after the icons in use. */
function use(f: IconFile | null): void {
  if (!f || f.builtAt <= file.builtAt) return
  file = f
  groups = loadIcons(f)
}

/** Loads the icons downloaded earlier, and downloads a newer build when the
 *  last check is old. Never throws: the icons in use stay on any failure. */
export function refreshIcons(ctx: ScalpelPluginContext): Promise<void> {
  checking ??= (async () => {
    const stored = await ctx.storage.get<StoredIcons>(STORAGE_ICONS).catch(() => null)
    if (stored && usable(stored.file)) use(stored.file)
    if (stored && Date.now() - stored.checkedAt < CHECK_EVERY) return
    try {
      const res = await ctx.fetch(REMOTE_ICONS, { cache: 'no-cache' })
      const remote: unknown = res.ok ? await res.json() : null
      const fresh = usable(remote) && remote.builtAt > file.builtAt ? remote : null
      use(fresh)
      const keep = fresh ?? (stored && usable(stored.file) ? stored.file : null)
      await ctx.storage.set(STORAGE_ICONS, { checkedAt: Date.now(), file: keep } satisfies StoredIcons)
    } catch (e) {
      ctx.log('stash ninja: icon update failed', e)
    }
  })().finally(() => (checking = null))
  return checking
}
