import { HotkeyField, type ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { useEffect, useState } from 'react'
import iconFile from './data/icons.json'
import { CURRENCIES, CURRENCY_LABEL, type Currency } from './prices'
import {
  type Config,
  DEFAULT_CONFIG,
  type LastFrame,
  type LastLog,
  loadConfig,
  STORAGE_CURRENCY,
  STORAGE_INVENTORY,
  STORAGE_LAST_FRAME,
  STORAGE_LAST_LOG,
  STORAGE_MIN_LABEL,
  STORAGE_SHOW_SUMMARY,
  STORAGE_SHOW_UNKNOWN,
} from './settings'

const box: React.CSSProperties = {
  background: 'var(--bg-card, #15181e)',
  border: '1px solid var(--border, #2a2f38)',
  borderRadius: 6,
  padding: 12,
}

const dim = 'var(--text-dim, #9aa0a8)'
const accent = 'var(--accent, #c8a060)'
const linkButton: React.CSSProperties = { background: 'transparent', color: accent, border: 'none', cursor: 'pointer', padding: 0 }

// --- Overlay hotkey -------------------------------------------------------
// Scalpel keeps the overlay toggle with its app macros, as the action
// "plugin-overlay:<id>". The SDK has no call to bind it, so the tab reads and
// writes that list through the host's settings bridge, like Settings → Macros.

interface Macro {
  action: string
  hotkey: string
  [k: string]: unknown
}
interface HostSettings {
  appMacros?: Macro[]
  hotkey?: string
  priceCheckHotkey?: string
  developerMode?: boolean
}
interface HostApi {
  getSettings(): Promise<HostSettings>
  setSetting(key: string, value: unknown): Promise<void>
  onSettingUpdated?(cb: (key: string, value: unknown) => void): () => void
}
function hostApi(): HostApi | null {
  const api = (window as unknown as { api?: Partial<HostApi> }).api
  return api?.getSettings && api.setSetting ? (api as HostApi) : null
}

function HotkeyBox({ ctx }: { ctx: ScalpelPluginContext }) {
  const action = `plugin-overlay:${ctx.pluginId}`
  const api = hostApi()
  const [hotkey, setHotkey] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    void api
      ?.getSettings()
      .then((s) => setHotkey(s.appMacros?.find((m) => m.action === action)?.hotkey ?? ''))
      .catch(() => setHotkey(''))
  }, [])

  const bind = async (next: string) => {
    if (!api) return
    const s = await api.getSettings()
    const macros = [...(s.appMacros ?? [])]
    if (next) {
      const clash = macros.some((m) => m.action !== action && m.hotkey === next) || s.hotkey === next || s.priceCheckHotkey === next
      if (clash) {
        setError(`${next} is already used by another Scalpel hotkey.`)
        return
      }
    }
    const i = macros.findIndex((m) => m.action === action)
    if (i >= 0) macros[i] = { ...macros[i], hotkey: next }
    else macros.push({ action, hotkey: next })
    await api.setSetting('appMacros', macros)
    setError('')
    setHotkey(next)
  }

  return (
    <div style={box}>
      <div style={{ fontWeight: 600, marginBottom: 6 }}>Hotkey</div>
      <div style={{ color: dim, marginBottom: 8, lineHeight: 1.5 }}>
        Open a stash tab or your inventory and press it: every currency-exchange item in them gets its poe.ninja price, and the total of
        each shows beside the stash. Press it again or Esc to hide them. It is the same key as <b>Toggle Stash Ninja</b> in Settings → Macros.
      </div>
      {!api ? (
        <div style={{ color: dim }}>Bind it in Settings → Macros.</div>
      ) : hotkey === null ? null : (
        <div style={{ maxWidth: 420 }}>
          <HotkeyField value={hotkey} onChange={(v) => void bind(v)} placeholder="Click to set a hotkey" />
        </div>
      )}
      {error && <div style={{ color: '#ff6b6b', marginTop: 6 }}>{error}</div>}
    </div>
  )
}

// --- Display ----------------------------------------------------------------

const MIN_LABEL_STEPS = [0, 1, 5, 10, 50, 100]

function Check({ checked, onChange, title, text }: { checked: boolean; onChange: (v: boolean) => void; title: string; text: string }) {
  return (
    <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer' }}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ marginTop: 3 }} />
      <span>
        <span style={{ display: 'block' }}>{title}</span>
        <span style={{ display: 'block', color: dim, fontSize: 11 }}>{text}</span>
      </span>
    </label>
  )
}

function DisplayBox({ ctx }: { ctx: ScalpelPluginContext }) {
  const [cfg, setCfg] = useState<Config | null>(null)
  useEffect(() => {
    void loadConfig(ctx).then(setCfg)
  }, [])
  const set = <K extends keyof Config>(key: K, storageKey: string, value: Config[K]) => {
    setCfg((c) => (c ? { ...c, [key]: value } : c))
    void ctx.storage.set(storageKey, value)
  }
  if (!cfg) return null
  return (
    <>
      <div style={box}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>Currency</div>
        <div style={{ color: dim, marginBottom: 8, lineHeight: 1.5 }}>
          Prices come from the poe.ninja snapshot Scalpel keeps for Price Check, for the league selected in Scalpel.
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxWidth: 520 }}>
          {CURRENCIES.map((c: Currency) => (
            <label key={c} style={{ display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer' }}>
              <input type="radio" name="currency" checked={cfg.currency === c} onChange={() => set('currency', STORAGE_CURRENCY, c)} />
              <span>{CURRENCY_LABEL[c]}</span>
            </label>
          ))}
        </div>
      </div>
      <div style={box}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>Labels</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span>Hide stacks worth less than</span>
            <select
              value={cfg.minLabel}
              onChange={(e) => set('minLabel', STORAGE_MIN_LABEL, Number(e.target.value))}
              style={{ background: 'var(--bg, #0e1014)', color: 'inherit', border: '1px solid var(--border, #2a2f38)', borderRadius: 4 }}
            >
              {MIN_LABEL_STEPS.map((v) => (
                <option key={v} value={v}>
                  {v === 0 ? 'nothing (show all)' : `${v} exalted`}
                </option>
              ))}
            </select>
          </label>
          <Check
            checked={cfg.inventory}
            onChange={(v) => set('inventory', STORAGE_INVENTORY, v)}
            title="Price the inventory too"
            text="When the inventory is open, with a total of its own. Includes the extra slots of a Titan's Colossal Capacity."
          />
          <Check
            checked={cfg.showSummary}
            onChange={(v) => set('showSummary', STORAGE_SHOW_SUMMARY, v)}
            title="Show the totals"
            text="The total and the most valuable stacks of the stash tab and of the inventory, in a box beside the stash."
          />
          <Check
            checked={cfg.showUnknown}
            onChange={(v) => set('showUnknown', STORAGE_SHOW_UNKNOWN, v)}
            title="Mark items without a price"
            text="A ? on items that are not on poe.ninja's exchange or were not recognised, a – on recognised items with no price."
          />
        </div>
        <div style={{ marginTop: 10 }}>
          <button
            type="button"
            onClick={() => {
              setCfg(DEFAULT_CONFIG)
              void ctx.storage.set(STORAGE_CURRENCY, DEFAULT_CONFIG.currency)
              void ctx.storage.set(STORAGE_MIN_LABEL, DEFAULT_CONFIG.minLabel)
              void ctx.storage.set(STORAGE_SHOW_SUMMARY, DEFAULT_CONFIG.showSummary)
              void ctx.storage.set(STORAGE_SHOW_UNKNOWN, DEFAULT_CONFIG.showUnknown)
              void ctx.storage.set(STORAGE_INVENTORY, DEFAULT_CONFIG.inventory)
            }}
            style={linkButton}
          >
            Reset to defaults
          </button>
        </div>
      </div>
    </>
  )
}

function AboutBox() {
  return (
    <div style={box}>
      <div style={{ fontWeight: 600, marginBottom: 6 }}>What gets priced</div>
      <div style={{ color: dim, lineHeight: 1.5 }}>
        Items poe.ninja tracks on PoE2's currency exchange (currency, essences, runes, soul cores, omens, catalysts, fragments and the
        rest), in any tab type (normal, quad and special tabs) and in the inventory. Items are recognised by their icon, stack sizes are read from the cell.
        Labels in blue (≥) are lower bounds: uncut gems share one icon across levels, so they are valued as the cheapest of them. Greater
        and Perfect orbs are told apart by their tier mark (II, III). Icon data: {(iconFile as { builtAt: string }).builtAt}, {(iconFile as { groups: unknown[] }).groups.length} icons.
      </div>
    </div>
  )
}

// --- Tab ----------------------------------------------------------------------

/** Scalpel's Settings → Developer → Developer mode, kept up to date. */
function useDeveloperMode(): boolean {
  const [dev, setDev] = useState(false)
  useEffect(() => {
    const api = hostApi()
    if (!api) return
    void api
      .getSettings()
      .then((s) => setDev(s.developerMode === true))
      .catch(() => undefined)
    return api.onSettingUpdated?.((key, value) => {
      if (key === 'developerMode') setDev(value === true)
    })
  }, [])
  return dev
}

/** The last capture as a PNG (what GitHub and chat apps take from the clipboard). */
async function framePng(url: string): Promise<Blob> {
  const image = new Image()
  image.src = url
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  canvas.getContext('2d')!.drawImage(image, 0, 0)
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no PNG'))), 'image/png'))
}

/** The stash and inventory areas of the last capture, to copy or save for a bug report:
 *  with HDR and similar settings the capture can look unlike a screenshot. */
function LastCapture({ frame }: { frame: LastFrame }) {
  const [status, setStatus] = useState('')
  const say = (s: string) => {
    setStatus(s)
    setTimeout(() => setStatus((now) => (now === s ? '' : now)), 3000)
  }
  if (!frame.image) return <div style={{ color: dim, marginTop: 8 }}>Capture not stored ({frame.skipped ?? 'too large'}).</div>
  const url = frame.image
  const copy = () =>
    void framePng(url)
      .then((png) => navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]))
      .then(
        () => say('Copied: paste it into the GitHub issue.'),
        () => say('Copy failed: use Save instead.'),
      )
  const save = () =>
    void framePng(url)
      .then((png) => {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(png)
        a.download = `stash-ninja-capture-${frame.at}.png`
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
      })
      .catch(() => say('Save failed.'))
  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'baseline', marginBottom: 6 }}>
        <span style={{ fontWeight: 600 }}>Last capture</span>
        <span style={{ color: dim }}>
          {frame.width}x{frame.height}
        </span>
        <button type="button" onClick={copy} style={linkButton}>
          Copy
        </button>
        <button type="button" onClick={save} style={linkButton}>
          Save
        </button>
        <span style={{ color: dim }}>{status}</span>
      </div>
      <img src={url} alt="The stash and inventory as the plugin captured them" style={{ maxWidth: '100%', borderRadius: 4 }} />
    </div>
  )
}

export function Panel({ ctx }: { ctx: ScalpelPluginContext }) {
  const [last, setLast] = useState<LastLog | null>(null)
  const [frame, setFrame] = useState<LastFrame | null>(null)
  const dev = useDeveloperMode()
  const reloadLog = () => {
    void ctx.storage
      .get<LastLog>(STORAGE_LAST_LOG)
      .then(setLast)
      .catch(() => undefined)
    void ctx.storage
      .get<LastFrame>(STORAGE_LAST_FRAME)
      .then(setFrame)
      .catch(() => undefined)
  }
  useEffect(reloadLog, [])

  return (
    <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12, overflow: 'auto', height: '100%' }}>
      <HotkeyBox ctx={ctx} />
      <DisplayBox ctx={ctx} />
      <AboutBox />
      {/* What the last overlay run saw: for troubleshooting, developer mode only. */}
      {dev && (
        <div style={box}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ fontWeight: 600 }}>Last reading</span>
            <button type="button" onClick={reloadLog} style={linkButton}>
              Refresh
            </button>
          </div>
          {last ? (
            <>
              <div style={{ color: dim, marginBottom: 6 }}>{new Date(last.at).toLocaleString()}</div>
              <pre style={{ margin: 0, fontSize: 11, whiteSpace: 'pre-wrap', userSelect: 'text' }}>{last.log.join('\n')}</pre>
              {frame && <LastCapture frame={frame} />}
            </>
          ) : (
            <div style={{ color: dim }}>No reading yet.</div>
          )}
        </div>
      )}
    </div>
  )
}
