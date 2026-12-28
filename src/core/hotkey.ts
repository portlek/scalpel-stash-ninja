/**
 * The key that toggles the plugin's overlay. Scalpel keeps it with its app
 * macros, as the action "plugin-overlay:<id>". The SDK has no call to bind it,
 * so the plugin reads and writes that list through the host's settings
 * bridge, like Settings → Macros.
 */

import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { type HostApi, type HostSettings, hostApi } from './host'

/** Ctrl+R. */
export const DEFAULT_HOTKEY = 'CommandOrControl+R'
/** Set once the default was offered: a key the user clears stays cleared. */
const STORAGE_DEFAULTED = 'hotkeyDefaulted'

const actionOf = (pluginId: string) => `plugin-overlay:${pluginId}`

export function boundHotkey(s: HostSettings, pluginId: string): string {
  return s.appMacros?.find((m) => m.action === actionOf(pluginId))?.hotkey ?? ''
}

/** Whether something else in Scalpel uses `hotkey`. */
export function isTaken(s: HostSettings, hotkey: string, pluginId: string): boolean {
  const sheets = s.activeProfile?.cheatSheets
  const others = [
    s.hotkey,
    s.priceCheckHotkey,
    ...(s.appMacros ?? []).filter((m) => m.action !== actionOf(pluginId)).map((m) => m.hotkey),
    ...(s.chatCommands ?? []).map((c) => c.hotkey),
    sheets?.globalHotkey,
    ...(sheets?.categories ?? []).map((c) => c.hotkey),
  ]
  return others.includes(hotkey)
}

/** The bridge, when it can read and write settings. */
export function hotkeyApi(): HostApi | null {
  const api = hostApi()
  return api.getSettings && api.setSetting ? (api as HostApi) : null
}

/** Binds the overlay to `hotkey` ('' unbinds it); false when it is taken. */
export async function bindHotkey(api: HostApi, pluginId: string, hotkey: string): Promise<boolean> {
  const s = await api.getSettings()
  if (hotkey && isTaken(s, hotkey, pluginId)) return false
  const action = actionOf(pluginId)
  const macros = [...(s.appMacros ?? [])]
  const i = macros.findIndex((m) => m.action === action)
  if (i >= 0) macros[i] = { ...macros[i], hotkey }
  else macros.push({ action, hotkey })
  await api.setSetting('appMacros', macros)
  return true
}

/** On the plugin's first start, binds the default key: unless the overlay has
 *  a key already, or the default is taken. */
export async function bindDefaultHotkey(ctx: ScalpelPluginContext, api = hotkeyApi()): Promise<void> {
  if (!api || (await ctx.storage.get(STORAGE_DEFAULTED))) return
  if (!boundHotkey(await api.getSettings(), ctx.pluginId)) await bindHotkey(api, ctx.pluginId, DEFAULT_HOTKEY)
  await ctx.storage.set(STORAGE_DEFAULTED, true)
}
