/** Prices the items of the open Currency Exchange window, and lists the best flips. */

import type { Frame } from '../core/capture'
import { currencyIcons } from '../core/currency-icons'
import { canvasMeasure } from '../core/draw'
import { wireHover } from '../core/hover'
import type { Box } from '../core/image'
import { lineOcr, LOADING_OCR } from '../core/ocr'
import { PairLookup } from '../core/pairs'
import type { Spot } from '../core/spot'
import { redraw } from '../core/redraw'
import { ms, type Report, type Session } from '../session'
import { FLIP_SORTS, moveBox, saveConfig } from '../settings'
import { bestFlip, flipText, marginText } from './flips'
import { readTiles } from './read'
import { type Item, renderFlips } from './render'
import { findTiles } from './tiles'

/** Frames looked at for a whole one: the first can be half drawn. */
const MAX_FRAMES = 4

export async function priceExchange(s: Session, first: Frame, tiles: Box[]): Promise<Report | null> {
  const start = performance.now()
  let frame = first
  let boxes = tiles
  for (let n = 1; n < MAX_FRAMES; n++) {
    const next = await s.capture.next()
    if (!next) break
    const again = findTiles(next.img)
    const same = again.length === boxes.length && again.every((b, i) => Math.abs(b.y - boxes[i].y) <= 2)
    if (same) break
    if (again.length) [frame, boxes] = [next, again]
  }
  s.capture.close()
  if (!s.current()) return null
  const { img, scale } = frame
  const measure = canvasMeasure()
  await s.busy(lineOcr.ready ? 'Reading the items…' : LOADING_OCR)
  const { book, about } = await s.prices
  if (!s.current()) return null

  // An item's rates are looked up as soon as its name is read, and both are
  // drawn as they come.
  const items: Item[] = boxes.map((box) => ({ tile: { box, text: '', end: { x: box.x + box.h, y: box.y }, lines: 0 }, match: null, flip: undefined }))
  const icons = currencyIcons(s.ctx.getPoeVersion())
  let named = 0
  let loading = !lineOcr.ready
  const busy = () => {
    if (loading) return LOADING_OCR
    if (named < items.length) return `Reading the items… ${named} of ${items.length}`
    const left = items.filter((i) => i.flip === undefined).length
    return left ? `Looking up the rates… ${items.length - left} of ${items.length}` : undefined
  }
  let sort = s.cfg.flipSort
  /** A click on the column sorted by goes back to the first order. */
  const sortBy = (by: string) => {
    sort = FLIP_SORTS.find((f) => f === by && f !== sort) ?? 'best'
    void saveConfig(s.ctx, { flipSort: sort }).catch(() => undefined)
    draw()
  }
  const onMove = (to: Spot) => {
    moveBox(s.ctx, s.cfg, 'exchange', to)
    draw()
  }
  const draw = () => {
    if (!s.current()) return
    const opt = { book, currency: s.cfg.currency, caption: s.ctx.getLeague(), icons, busy: busy(), sort, spot: s.cfg.boxSpots.exchange }
    const svg = s.showSvg(renderFlips(items, img.width, img.height, measure, opt), scale)
    wireHover(s.ctx, svg, scale, { onSort: sortBy, onMove })
  }
  const drawing = redraw(draw)
  const known = new Map<string, Item['flip']>()
  const rates = new PairLookup((name, pairs) => {
    const flip = pairs && bestFlip(pairs, book)
    for (const i of items) if (i.match?.name === name) i.flip = flip
    known.set(name, flip)
    drawing.ask()
  }, s.current)
  let reading: number
  try {
    drawing.ask()
    const ocr = await lineOcr.get()
    loading = false
    drawing.ask()
    await s.busy('Reading the items…')
    await readTiles(img, boxes, ocr, (tile, i) => {
      const match = book.find(tile.text)
      items[i] = { tile, match, flip: match ? known.get(match.name) : null }
      named++
      if (match && s.current()) rates.add(match.name)
      drawing.ask()
    })
    reading = performance.now() - start
    if (s.current() && busy()) await s.busy('Looking up the rates…')
    await rates.done()
  } finally {
    drawing.stop()
  }
  if (!s.current()) return null
  draw()
  const log = [
    about,
    `${items.length} tiles, names ${ms(reading)}, all ${ms(performance.now() - start)}`,
    ...items.map(({ tile, match, flip }) => {
      const what = !match ? 'no match' : flip ? `${flipText(flip)} ${marginText(flip.margin)}, ${flip.volume.toFixed(1)} div/h` : 'no two busy markets'
      return `"${tile.text}" -> ${match ? `${match.name}: ` : ''}${what}`
    }),
  ]
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  const pad = Math.round(img.height * 0.05)
  const area = { x: Math.max(0, x - pad), y: Math.max(0, y - pad), w: 0, h: 0 }
  area.w = Math.min(img.width, Math.max(...boxes.map((b) => b.x + b.w)) + pad) - area.x
  area.h = Math.min(img.height, Math.max(...boxes.map((b) => b.y + b.h)) + pad) - area.y
  return { log, frame, areas: [area] }
}
