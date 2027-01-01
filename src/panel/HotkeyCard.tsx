import { HotkeyField, type ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { useEffect, useState } from 'react'
import { bindHotkey, boundHotkey, hotkeyApi } from '../core/hotkey'
import { Banner, Section, text } from './ui'

export function HotkeyCard({ ctx }: { ctx: ScalpelPluginContext }) {
  const api = hotkeyApi()
  const [hotkey, setHotkey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void api
      ?.getSettings()
      .then((s) => setHotkey(boundHotkey(s, ctx.pluginId)))
      .catch(() => setHotkey(''))
  }, [])

  const bind = async (next: string) => {
    if (!api) return
    const ok = await bindHotkey(api, ctx.pluginId, next)
    setError(ok ? null : `${next} is already used by another Scalpel hotkey.`)
    if (ok) setHotkey(next)
  }

  return (
    <Section title="Hotkey">
      {!api ? (
        <div style={text}>Bind it in Settings → Macros.</div>
      ) : hotkey === null ? null : (
        <HotkeyField value={hotkey} onChange={(v) => void bind(v)} placeholder="Click to set a hotkey" />
      )}
      <Banner message={error} tone="error" />
      <div style={text}>
        Press it with a stash tab, your inventory, the Ritual window, the Runeshape Combinations list, the item list of the Currency
        Exchange or the Well of Souls open. Again, or Esc, hides the prices. Also in Settings → Macros, as <b>Toggle Stash Ninja</b>.
      </div>
    </Section>
  )
}
