/** Prices the items of the open Currency Exchange window, and lists the best flips. */

import type { Frame } from '../core/capture'
import { currencyIcons } from '../core/currency-icons'
import { canvasMeasure } from '../core/draw'
import { wireHover } from '../core/hover'
import type { Box } from '../core/image'
import { lineOcr, LOADING_OCR } from '../core/ocr'
import { lookUpPairs } from '../core/pairs'
import { ms, type Report, type Session } from '../session'
import { bestFlip, flipText, marginText } from './flips'
import { readTiles, type Tile } from './read'
import { type Item, renderFlips } from './render'
import { findTiles } from './tiles'

/** Frames looked at for a whole one: the first can be half drawn. */
const MAX_FRAMES = 4
/** Between two drawings while the rates come in. */
const REDRAW_MS = 250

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
  const read: Tile[] = await readTiles(img, boxes, await lineOcr.get())
  const reading = performance.now() - start
  const { book, about } = await s.prices
  if (!s.current()) return null

  const items: Item[] = read.map((tile) => {
    const match = book.find(tile.text)
    return { tile, match, flip: match ? undefined : null }
  })
  const icons = currencyIcons(s.ctx.getPoeVersion())
  const draw = () => {
    if (!s.current()) return
    const opt = { book, currency: s.cfg.currency, caption: s.ctx.getLeague(), icons }
    wireHover(s.ctx, s.showSvg(renderFlips(items, img.width, img.height, measure, opt), scale), scale)
  }
  draw()
  await s.busy('Looking up the rates…')
  let drawn = performance.now()
  await lookUpPairs(
    items.flatMap((i) => (i.match ? [i.match.name] : [])),
    (name, pairs) => {
      for (const i of items) if (i.match?.name === name) i.flip = pairs && bestFlip(pairs, book)
      if (performance.now() - drawn < REDRAW_MS) return
      draw()
      drawn = performance.now()
    },
    s.current,
  )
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
