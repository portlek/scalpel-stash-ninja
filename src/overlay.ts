/** The annotation overlay: capture the stash and the inventory, price what is in them, draw the labels. */

import type { GameCapture, ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { createWorker } from 'tesseract.js'
import { analyze, summarize } from './analyze'
import { panelRect, stashRight } from './detect'
import type { DigitReader } from './count'
import digitFile from './data/digits.json'
import iconFile from './data/icons.json'
import { TemplateReader, type TemplateSet } from './digits/read'
import { type IconFile, loadIcons } from './identify'
import { DIGIT_PARAMS, readerPool, tesseractReader } from './ocr'
import { inventoryRect } from './inventory'
import { findPanels } from './panels'
import { priceBook } from './prices'
import { canvasMeasure, HOVER, renderPending, renderPrices, type Section } from './render'
import { loadConfig, STORAGE_LAST_FRAME, STORAGE_LAST_LOG } from './settings'
import type { Rgba } from './signature'
import { grabGameFrame } from './stream'

const icons = loadIcons(iconFile as IconFile)

/** Without the inventory, the capture fallback reads this much of the window
 *  width (in game heights): the stash panel, on the left. */
const READ_WIDTH = 0.66

let readerPromise: Promise<DigitReader> | null = null

/** The digit templates, resampled for the last frame height seen. */
let templates: { height: number; reader: TemplateReader } | null = null
function getTemplates(height: number): TemplateReader {
  if (templates?.height !== height) templates = { height, reader: new TemplateReader(digitFile as TemplateSet, height) }
  return templates.reader
}

const WORKERS = Math.max(1, Math.min(2, (navigator.hardwareConcurrency || 2) - 1))

/** Tesseract workers, created on first use (the first run downloads the OCR
 *  engine and English data from jsDelivr; the browser caches them after that).
 *  Stack sizes are read with the digit templates; OCR only reads the ones
 *  they are unsure of. */
function getReader(): Promise<DigitReader> {
  const encode = (img: Rgba) => {
    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    const g = canvas.getContext('2d')!
    const image = g.createImageData(img.width, img.height)
    image.data.set(img.data)
    g.putImageData(image, 0, 0)
    return canvas
  }
  readerPromise ??= Promise.all(
    Array.from({ length: WORKERS }, async () => {
      const worker = await createWorker('eng', 1)
      await worker.setParameters(DIGIT_PARAMS as never)
      return tesseractReader(worker, encode)
    }),
  ).then(readerPool)
  readerPromise.catch(() => (readerPromise = null))
  return readerPromise
}

/** Plugin storage holds at most 5 MB in all. */
const FRAME_MAX_CHARS = 3_500_000

/** Developer mode only: keep the stash and inventory areas of the last capture
 *  (an image data URL in the plugin's storage), to rerun a failed reading
 *  offline: in their places, the rest left black.
 *  Lossless WebP where the browser makes it smaller than PNG; a frame too
 *  large to store is recorded as skipped. */
async function saveFrame(ctx: ScalpelPluginContext, img: Rgba, withInventory: boolean): Promise<void> {
  const api = (window as unknown as { api?: { getSettings?(): Promise<{ developerMode?: boolean }> } }).api
  const dev = await api?.getSettings?.().then((s) => s.developerMode === true, () => false)
  if (!dev) return
  const r = panelRect(img.width, img.height)
  const canvas = document.createElement('canvas')
  canvas.width = img.width
  canvas.height = img.height
  const g = canvas.getContext('2d')!
  const image = g.createImageData(img.width, img.height)
  image.data.set(img.data)
  g.putImageData(image, 0, 0)
  const crop = document.createElement('canvas')
  const areas = [{ x: 0, y: 0, w: stashRight(img.width, img.height), h: r.y + r.h }]
  if (withInventory) areas.push(inventoryRect(img.width, img.height))
  crop.width = Math.max(...areas.map((a) => a.x + a.w))
  crop.height = Math.max(...areas.map((a) => a.y + a.h))
  const cg = crop.getContext('2d')!
  cg.fillRect(0, 0, crop.width, crop.height)
  for (const a of areas) cg.drawImage(canvas, a.x, a.y, a.w, a.h, a.x, a.y, a.w, a.h)
  // Chromium encodes WebP losslessly at quality 1.
  const urls = [crop.toDataURL('image/webp', 1), crop.toDataURL('image/png')].filter((u) => u.startsWith('data:image/'))
  const url = urls.sort((a, b) => a.length - b.length)[0]
  const meta = { at: Date.now(), width: img.width, height: img.height }
  if (!url || url.length > FRAME_MAX_CHARS) {
    await ctx.storage.set(STORAGE_LAST_FRAME, { ...meta, skipped: `${url?.length ?? 0} chars` })
    return
  }
  await ctx.storage.set(STORAGE_LAST_FRAME, { ...meta, image: url })
}

/** Where the frame sits over the game: frame size, frame px per CSS px, and
 *  the frame's top-left in game CSS px. */
type Frame = Pick<GameCapture, 'width' | 'height' | 'scale' | 'origin'>

/** The game window, or (without the inventory) its left part, as an image
 *  whose top-left is the game's. */
async function captureGame(ctx: ScalpelPluginContext, withInventory: boolean): Promise<{ img: Rgba; frame: Frame; captured: string } | null> {
  // Preferred: a frame from a media stream, captured off Scalpel's main process.
  const t = await grabGameFrame()
  if (t) {
    const { img } = t
    return { img, frame: { width: img.width, height: img.height, scale: t.scale, origin: { x: 0, y: 0 } }, captured: `stream ${img.width}x${img.height}` }
  }
  const probe = await ctx.captureGameWindow({ x: 0, y: 0, width: 1, height: 1 })
  if (!probe) return null
  const { width: gw, height: gh } = probe.gameSize
  const cap = await ctx.captureGameWindow({ x: 0, y: 0, width: withInventory ? gw : Math.min(gw, Math.round(gh * READ_WIDTH)), height: gh })
  if (!cap) return null
  return { img: { width: cap.width, height: cap.height, data: cap.pixels }, frame: cap, captured: `area ${cap.width}x${cap.height}` }
}

/** The host's poe.ninja snapshot; fetched now if the host has none yet. */
async function getSnapshot(ctx: ScalpelPluginContext) {
  const snap = await ctx.prices.getPrices()
  if (snap.prices.length) return snap
  await ctx.prices.refresh().catch(() => undefined)
  return ctx.prices.getPrices()
}

export function mountOverlay(ctx: ScalpelPluginContext, container: HTMLElement): () => void {
  const measure = canvasMeasure()
  const layer = document.createElement('div')
  layer.style.cssText = 'position:absolute;inset:0;pointer-events:none'
  container.appendChild(layer)
  let run = 0

  /** Removes everything drawn, and gives the mouse back to the game. */
  const clear = () => {
    layer.innerHTML = ''
    ctx.setInteractiveRegion(null)
  }

  /** Hovering an item row of the summary highlights that item's cells. The
   *  overlay leaves the mouse to the game everywhere but over the summary. */
  const wireHover = (svg: SVGSVGElement, cap: Frame) => {
    const box = svg.querySelector(`[${HOVER.box}]`)
    if (!box) {
      ctx.setInteractiveRegion(null)
      return
    }
    const css = (attr: string) => Number(box.getAttribute(attr)) / cap.scale
    ctx.setInteractiveRegion({ x: cap.origin.x + css('x'), y: cap.origin.y + css('y'), width: css('width'), height: css('height') })
    for (const row of svg.querySelectorAll<SVGGElement>(`[${HOVER.row}]`)) {
      const highlight = svg.querySelector<SVGGElement>(`[${HOVER.highlight}="${row.getAttribute(HOVER.row)}"]`)
      const area = row.querySelector('rect')
      row.addEventListener('mouseenter', () => {
        if (highlight) highlight.style.display = ''
        area?.setAttribute('fill', HOVER.rowFill)
      })
      row.addEventListener('mouseleave', () => {
        if (highlight) highlight.style.display = 'none'
        area?.setAttribute('fill', 'transparent')
      })
    }
  }

  /** Puts frame-px SVG markup over the game window. */
  const show = (svgMarkup: string, cap: Frame) => {
    layer.innerHTML = svgMarkup
    const svg = layer.querySelector('svg')
    if (!svg) return
    svg.setAttribute('width', String(cap.width / cap.scale))
    svg.setAttribute('height', String(cap.height / cap.scale))
    svg.style.cssText = `position:absolute;left:${cap.origin.x}px;top:${cap.origin.y}px`
    wireHover(svg, cap)
  }

  /** A short message near the top-left, where the stash would be. */
  const message = (text: string) => {
    clear()
    const div = document.createElement('div')
    div.textContent = text
    div.style.cssText =
      'position:absolute;left:4%;top:12%;padding:6px 10px;border-radius:4px;background:rgba(14,14,16,0.9);' +
      "border:1px solid #ff9a3c;color:#ff9a3c;font:600 14px 'Segoe UI',Arial,sans-serif"
    layer.appendChild(div)
  }

  const refresh = async () => {
    const id = ++run
    clear() // nothing of ours in the capture
    if (ctx.getPoeVersion() !== 2) {
      message('Stash Ninja prices Path of Exile 2 stashes only')
      return
    }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const cfg = await loadConfig(ctx)
    const t0 = performance.now()
    const got = await captureGame(ctx, cfg.inventory)
    const tCap = performance.now()
    if (id !== run) return
    if (!got) return // PoE not focused
    const { img, frame, captured } = got

    // Cells come from pixel colours alone: outline them at once while the rest
    // runs. A frame whose colours are shifted (HDR, brightness...) is mapped back first.
    const cal = findPanels(img, icons, cfg.inventory)
    const tCal = performance.now()
    const open = (['stash', 'inventory'] as const).filter((p) => cal[p].items.length)
    if (!open.length) {
      message(`Stash Ninja: no items found. Open a stash tab${cfg.inventory ? ' or your inventory' : ''}, then press the hotkey.`)
      const log = [`no items found (${captured})`, ...(cal.note ? [cal.note] : [])]
      void ctx.storage.set(STORAGE_LAST_LOG, { at: Date.now(), log })
      void saveFrame(ctx, img, cfg.inventory).catch((e) => ctx.log('stash ninja: frame not saved', e))
      return
    }
    show(renderPending(open.map((p) => cal[p].items), frame.width, frame.height, 'pricing…'), frame)
    // Loaded in the background, for the stack sizes the templates are unsure of.
    void getReader().catch(() => undefined)
    const read: DigitReader = (digits) => getReader().then((r) => r(digits))

    try {
      const snap = await getSnapshot(ctx)
      const tOcr = performance.now()
      const book = priceBook(snap.prices, ctx.getPoeVersion())
      const log: string[] = cal.note ? [cal.note] : []
      const sections: Section[] = []
      for (const panel of open) {
        const { items: boxes, cell } = cal[panel]
        const a = await analyze(cal.img, { boxes, cell }, cal.icons, book, read, cal.white, getTemplates(img.height), cal.picture)
        sections.push({ panel, items: a.items, summary: summarize(a.items), cell })
        log.push(`${panel}: ${a.log[0]}`, ...a.log.slice(1))
      }
      const tEnd = performance.now()
      if (id !== run) return
      const minLabel = cfg.minLabel * (book.rates.exalted ?? 1)
      show(
        renderPrices(sections, frame.width, frame.height, measure, {
          book,
          currency: cfg.currency,
          minLabel,
          showUnknown: cfg.showUnknown,
          showSummary: cfg.showSummary,
          caption: ctx.getLeague(),
          panelRight: stashRight(frame.width, frame.height),
        }),
        frame,
      )
      const ms = (from: number, to: number) => `${Math.round(to - from)} ms`
      log.unshift(
        `league ${ctx.getLeague()}, ${book.size} prices` +
          (snap.updatedAt ? ` from ${new Date(snap.updatedAt).toLocaleTimeString()}` : ' (not fetched yet)') +
          `, 1 div = ${book.rates.divine?.toFixed(1) ?? '?'} ${book.base}; icons from ${(iconFile as IconFile).builtAt}`,
      )
      const ocr = sections.flatMap((s) => s.items).filter((i) => i.status !== 'unknown' && i.countBy === 'ocr').length
      log.push(
        `time: capture ${ms(t0, tCap)}, cells ${ms(tCap, tCal)}, prices ${ms(tCal, tOcr)}, analysis ${ms(tOcr, tEnd)} (stack sizes by OCR: ${ocr}, ${captured})`,
      )
      void ctx.storage.set(STORAGE_LAST_LOG, { at: Date.now(), log })
      void saveFrame(ctx, img, cfg.inventory).catch((e) => ctx.log('stash ninja: frame not saved', e))
    } catch (e) {
      ctx.log('stash ninja: pricing failed', e)
      if (id === run) message('Stash Ninja: pricing failed (see the log in the Stash Ninja tab)')
    }
  }

  void refresh()
  const off = ctx.onOverlayVisibility((visible) => {
    if (visible) void refresh()
    else {
      run++
      clear()
    }
  })
  return () => {
    run++
    off()
    clear()
    layer.remove()
  }
}
