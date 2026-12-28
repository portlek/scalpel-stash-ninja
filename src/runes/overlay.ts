/** Prices the rewards of the Runeshape Combinations list. */

import type { Frame } from '../core/capture'
import { currencyIcons } from '../core/currency-icons'
import { canvasMeasure } from '../core/draw'
import type { Rgba } from '../core/image'
import { lineOcr as ocr, LOADING_OCR } from '../core/ocr'
import { busiestPairs } from '../core/pairs'
import { ms, type Report, type Session } from '../session'
import { type Label, matchedNames, priceLabels, renderSvg } from './labels'
import { readRewards } from './read'
import { type List, listPart } from './rows'
import { steadyFrame } from './steady'

/** `part` of the frame `first` shows `list`. With `doubtful`, it may also be something that only
 *  looks like it: null when none of its rows names an item. */
export async function priceRunes(s: Session, first: Frame, part: Rgba, list: List, doubtful: boolean): Promise<Report | null> {
  const start = performance.now()
  const next = async () => {
    const frame = await s.capture.next()
    return frame && listPart(frame.img)
  }
  const { img, rows, gain, frames } = await steadyFrame(part, next, list)
  s.capture.close()
  if (!s.current()) return null
  // Px of the smaller picture of the list per CSS px, and the window's width in them.
  const k = img.height / first.img.height
  const scale = first.scale * k
  const width = Math.round(first.img.width * k)
  const measure = canvasMeasure()
  const draw = (labels: Label[], caption?: string) =>
    s.showSvg(renderSvg(labels, width, img.height, measure, caption, currencyIcons(s.ctx.getPoeVersion())), scale)

  // Rows come from pixel colours alone: mark them at once while OCR runs.
  if (!doubtful) draw(rows.map((row) => ({ row, text: '…', tone: 'pending' })))
  await s.busy(ocr.ready ? 'Reading the rewards…' : LOADING_OCR)
  const readings = await readRewards(img, await ocr.get(), { rows, gain })
  const { book, about } = await s.prices
  const names = matchedNames(readings, book)
  if (doubtful && !names.length) return null
  // 'auto' shows each item in the currency it trades in most.
  const busiest = s.cfg.currency === 'auto' ? await busiestPairs(names) : undefined
  const { labels, log } = priceLabels(readings, book, s.cfg, busiest)
  if (!s.current()) return null
  draw(labels, s.ctx.getLeague())
  if (gain > 1) log.push(`HDR: colours read as ${gain}x brighter than the game drew them`)
  if (gain < 1) log.push(`dark picture: colours read as ${gain}x as bright as usual`)
  log.push(`${rows.length} rows, ${frames} captures; ${ms(performance.now() - start)}`)
  const { height } = first.img
  return { log: [about, ...log], frame: first, areas: [{ x: 0, y: 0, w: Math.round(img.width / k), h: height }] }
}
