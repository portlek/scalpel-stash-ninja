import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { describe, expect, it } from 'vitest'
import type { HostApi, HostSettings } from '../../src/core/host'
import { bindDefaultHotkey, bindHotkey, boundHotkey, DEFAULT_HOTKEY } from '../../src/core/hotkey'

const ID = 'scalpel-stash-ninja'
const mine = (hotkey: string) => ({ action: `plugin-overlay:${ID}`, hotkey })

function host(settings: HostSettings) {
  const stored = new Map<string, unknown>()
  const api: HostApi = {
    getSettings: async () => settings,
    setSetting: async (key, value) => void Object.assign(settings, { [key]: value }),
  }
  const storage = { get: async (k: string) => stored.get(k) ?? null, set: async (k: string, v: unknown) => void stored.set(k, v) }
  const ctx = { pluginId: ID, storage } as unknown as ScalpelPluginContext
  return { api, ctx, key: () => boundHotkey(settings, ID), start: () => bindDefaultHotkey(ctx, api) }
}

describe('the default hotkey', () => {
  it('is bound on the first start, beside the other macros', async () => {
    const settings: HostSettings = { appMacros: [{ action: 'openRegex', hotkey: 'F5' }] }
    const h = host(settings)
    await h.start()
    expect(settings.appMacros).toEqual([{ action: 'openRegex', hotkey: 'F5' }, mine(DEFAULT_HOTKEY)])
  })
  it('fills an empty row of Settings → Macros', async () => {
    const settings: HostSettings = { appMacros: [mine('')] }
    await host(settings).start()
    expect(settings.appMacros).toEqual([mine(DEFAULT_HOTKEY)])
  })
  it('leaves a key the user chose alone', async () => {
    const h = host({ appMacros: [mine('F7')] })
    await h.start()
    expect(h.key()).toBe('F7')
  })
  it('stays cleared once the user cleared it', async () => {
    const h = host({})
    await h.start()
    await bindHotkey(h.api, ID, '')
    await h.start()
    expect(h.key()).toBe('')
  })
  it.each<HostSettings>([
    { hotkey: DEFAULT_HOTKEY },
    { priceCheckHotkey: DEFAULT_HOTKEY },
    { appMacros: [{ action: 'openRegex', hotkey: DEFAULT_HOTKEY }] },
    { chatCommands: [{ hotkey: DEFAULT_HOTKEY }] },
    { activeProfile: { cheatSheets: { categories: [{ hotkey: DEFAULT_HOTKEY }] } } },
  ])('does not take a key in use: %j', async (settings) => {
    const h = host(settings)
    await h.start()
    expect(h.key()).toBe('')
  })
})
