/** Prices the rewards of the Runeshape Combinations list. */

import type { Frame } from '../core/capture'
import { currencyIcons } from '../core/currency-icons'
import { canvasMeasure } from '../core/draw'
import type { Rgba } from '../core/image'
import { lineOcr as ocr, LOADING_OCR } from '../core/ocr'
import { busiestPair, PairLookup } from '../core/pairs'
import { redraw } from '../core/redraw'
import { ms, type Report, type Session } from '../session'
import { type Label, matchedNames, priceLabels, renderSvg } from './labels'
import { type Reading, readRewards } from './read'
import { type List, listPart, type Row } from './rows'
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
  const icons = currencyIcons(s.ctx.getPoeVersion())
  const draw = (labels: Label[], caption: string, busy: boolean) =>
    s.showSvg(renderSvg(labels, width, img.height, measure, caption, icons, busy), scale)

  // Rows come from pixel colours alone: mark them at once while OCR runs.
  const pending = (row: Row): Label => ({ row, text: '…', tone: 'pending' })
  const waiting = ocr.ready ? 'Reading the rewards…' : LOADING_OCR
  if (!doubtful) draw(rows.map(pending), waiting, true)
  await s.busy(waiting)
  const { book, about } = await s.prices
  if (!s.current()) return null

  // Each reward is priced as soon as it is read. 'auto' shows an item in the
  // currency it trades in most, once that is known.
  const read = new Map<Row, Reading>()
  const busiest = new Map<string, ReturnType<typeof busiestPair>>()
  const drawing = redraw(() => {
    const done = rows.flatMap((row) => read.get(row) ?? [])
    if (!s.current() || (doubtful && !matchedNames(done, book).length)) return
    const left = rows.length - done.length
    // Which one is the best is not known before all are read.
    const cfg = { ...s.cfg, highlightBest: s.cfg.highlightBest && !left }
    const labels = new Map(priceLabels(done, book, cfg, busiest).labels.map((l) => [l.row, l]))
    draw(rows.map((row) => labels.get(row) ?? pending(row)), left ? `Reading the rewards… ${done.length} of ${rows.length}` : 'Looking up the currencies…', true)
  })
  const pairs = new PairLookup((name, found) => {
    busiest.set(name, found && busiestPair(found))
    drawing.ask()
  }, s.current)
  let readings: Reading[]
  try {
    const reader = await ocr.get()
    await s.busy('Reading the rewards…')
    readings = await readRewards(img, reader, { rows, gain }, (r) => {
      read.set(r.row, r)
      if (s.cfg.currency === 'auto' && s.current()) for (const name of matchedNames([r], book)) pairs.add(name)
      drawing.ask()
    })
    if (doubtful && !matchedNames(readings, book).length) return null
    if (s.current()) await s.busy('Looking up the currencies…')
    await pairs.done()
  } finally {
    drawing.stop()
  }
  const { labels, log } = priceLabels(readings, book, s.cfg, busiest)
  if (!s.current()) return null
  draw(labels, s.ctx.getLeague(), false)
  if (gain > 1) log.push(`HDR: colours read as ${gain}x brighter than the game drew them`)
  if (gain < 1) log.push(`dark picture: colours read as ${gain}x as bright as usual`)
  log.push(`${rows.length} rows, ${frames} captures; ${ms(performance.now() - start)}`)
  const { height } = first.img
  return { log: [about, ...log], frame: first, areas: [{ x: 0, y: 0, w: Math.round(img.width / k), h: height }] }
}
