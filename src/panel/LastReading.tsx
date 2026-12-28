/** What the last press of the hotkey saw: for troubleshooting, developer mode only. */

import { Button, type ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { type CSSProperties, useEffect, useState } from 'react'
import { developerMode, hostApi } from '../core/host'
import { type LastFrame, type LastLog, STORAGE_LAST_FRAME, STORAGE_LAST_LOG } from '../diagnostics'
import { px, Section, text } from './ui'

const LOG: CSSProperties = {
  background: 'rgba(0,0,0,0.3)',
  borderRadius: 4,
  padding: '8px 12px',
  fontFamily: 'var(--font-mono)',
  fontSize: px(11),
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
  userSelect: 'text',
}

/** Scalpel's developer mode, kept up to date. */
function useDeveloperMode(): boolean {
  const [dev, setDev] = useState(false)
  useEffect(() => {
    void developerMode().then(setDev)
    return hostApi().onSettingUpdated?.((key, value) => {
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

/** The parts of the last capture that were read, to copy or save for a bug report:
 *  with HDR and similar settings the capture can look unlike a screenshot. */
function LastCapture({ frame }: { frame: LastFrame }) {
  const [status, setStatus] = useState('')
  const say = (s: string) => {
    setStatus(s)
    setTimeout(() => setStatus((now) => (now === s ? '' : now)), 3000)
  }
  if (!frame.image) return <div style={text}>Capture not stored ({frame.skipped ?? 'too large'}).</div>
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
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 6 }}>
        <span style={{ fontSize: px(12), fontWeight: 600 }}>Last capture</span>
        <span style={text}>
          {frame.width}x{frame.height}
          {frame.lossy && ', colours approximate'}
        </span>
        <Button size="sm" onClick={copy}>
          Copy
        </Button>
        <Button size="sm" onClick={save}>
          Save
        </Button>
        <span style={text}>{status}</span>
      </div>
      <img src={url} alt="What the plugin captured" style={{ maxWidth: '100%', borderRadius: 4 }} />
    </div>
  )
}

export function LastReading({ ctx }: { ctx: ScalpelPluginContext }) {
  const [last, setLast] = useState<LastLog | null>(null)
  const [frame, setFrame] = useState<LastFrame | null>(null)
  const dev = useDeveloperMode()
  const reload = () => {
    void ctx.storage.get<LastLog>(STORAGE_LAST_LOG).then(setLast, () => undefined)
    void ctx.storage.get<LastFrame>(STORAGE_LAST_FRAME).then(setFrame, () => undefined)
  }
  useEffect(reload, [])

  if (!dev) return null
  return (
    <Section
      title="Last reading"
      action={
        <Button size="sm" onClick={reload}>
          Refresh
        </Button>
      }
    >
      {last ? (
        <>
          <div style={text}>{new Date(last.at).toLocaleString()}</div>
          <pre style={LOG}>{last.log.join('\n')}</pre>
          {frame && <LastCapture frame={frame} />}
        </>
      ) : (
        <div style={text}>No reading yet.</div>
      )}
    </Section>
  )
}
