import { HotkeyField, type ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { useEffect, useState } from 'react'
import { bindHotkey, boundHotkey, hotkeyApi } from '../core/hotkey'
import { Card, text } from './ui'

export function HotkeyCard({ ctx }: { ctx: ScalpelPluginContext }) {
  const api = hotkeyApi()
  const [hotkey, setHotkey] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    void api
      ?.getSettings()
      .then((s) => setHotkey(boundHotkey(s, ctx.pluginId)))
      .catch(() => setHotkey(''))
  }, [])

  const bind = async (next: string) => {
    if (!api) return
    const ok = await bindHotkey(api, ctx.pluginId, next)
    setError(ok ? '' : `${next} is already used by another Scalpel hotkey.`)
    if (ok) setHotkey(next)
  }

  return (
    <Card title="Hotkey">
      <div style={{ ...text, marginBottom: 8 }}>
        One key for every window: open a stash tab, your inventory, the Ritual window, the Runeshape Combinations list or the item list of the Currency Exchange and press it.
        Press it again or Esc to hide the prices. It is the same key as <b>Toggle Stash Ninja</b> in Settings → Macros.
      </div>
      {!api ? (
        <div style={text}>Bind it in Settings → Macros.</div>
      ) : hotkey === null ? null : (
        <div style={{ maxWidth: 420 }}>
          <HotkeyField value={hotkey} onChange={(v) => void bind(v)} placeholder="Click to set a hotkey" />
        </div>
      )}
      {error && <div style={{ color: '#ff6b6b', marginTop: 6 }}>{error}</div>}
    </Card>
  )
}
