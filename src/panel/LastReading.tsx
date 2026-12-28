/** What the last press of the hotkey saw: for troubleshooting, developer mode only. */

import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { useEffect, useState } from 'react'
import { developerMode, hostApi } from '../core/host'
import { type LastFrame, type LastLog, STORAGE_LAST_FRAME, STORAGE_LAST_LOG } from '../diagnostics'
import { Card, dim, LinkButton } from './ui'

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
          {frame.lossy && ', colours approximate'}
        </span>
        <LinkButton onClick={copy}>Copy</LinkButton>
        <LinkButton onClick={save}>Save</LinkButton>
        <span style={{ color: dim }}>{status}</span>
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
    <Card title="Last reading" action={<LinkButton onClick={reload}>Refresh</LinkButton>}>
      {last ? (
        <>
          <div style={{ color: dim, marginBottom: 6 }}>{new Date(last.at).toLocaleString()}</div>
          <pre style={{ margin: 0, fontSize: 11, whiteSpace: 'pre-wrap', userSelect: 'text' }}>{last.log.join('\n')}</pre>
          {frame && <LastCapture frame={frame} />}
        </>
      ) : (
        <div style={{ color: dim }}>No reading yet.</div>
      )}
    </Card>
  )
}
