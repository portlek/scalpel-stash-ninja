/** Prices the rewards in the Ritual window. */

import type { Frame } from '../core/capture'
import { currencyIcons } from '../core/currency-icons'
import { canvasMeasure } from '../core/draw'
import { wireHover } from '../core/hover'
import { digitTemplates, ritualIcons } from '../data'
import { ms, type Report, type Session } from '../session'
import { readRitualFilter } from './filter'
import { cellBox, COLS, type Grid, ROWS } from './grid'
import type { Reward } from './rewards'
import { steadyReading } from './steady'
import { RitualReader } from './tone'
import { drawPending, renderRitual } from './view'

export const FILTER_WARNING =
  'Your item filter is applied to the Ritual window: rewards it hides are greyed out, and some cannot be priced exactly. ' +
  'See the Stash Ninja tab to turn it off.'

let reader: RitualReader | null = null

/** For the log: what was read, and how sure the matches are. */
function describe(r: Reward): string {
  const near = r.matches.slice(0, 2).map((m) => `${m.icon.items[0].name} ${m.distance.toFixed(2)}`)
  return `${r.col},${r.row} ${r.w}x${r.h}${r.unique ? ' unique' : ''}${r.grey ? ' grey' : ''}${r.deferred ? ' deferred' : ''} ${r.count}x ${r.items.length ? '' : 'not recognised '}(${near.join(', ')})`
}

/** `first` shows the window, with its rewards in `grid`; more frames are taken
 *  until one is sure to show all of it. */
export async function priceRitual(s: Session, first: Frame, grid: Grid): Promise<Report | null> {
  const start = performance.now()
  drawPending(s.layer, (grid.x + (COLS / 2) * grid.pitch) / first.scale)
  // Painted before the reading keeps the page busy.
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  const filter = readRitualFilter(s.ctx)
  reader ??= new RitualReader(ritualIcons())
  const known = await s.shift.get()
  reader.start(known && 'gain' in known ? known.gain : undefined)
  const by = reader
  let reading = 0
  let unread: Frame | null = first
  const got = await steadyReading(
    async () => {
      const frame = unread ?? (await s.capture.fresh())
      unread = null
      return s.current() ? frame : null
    },
    (img) => {
      const from = performance.now()
      const result = by.read(img, digitTemplates(img.height))
      reading += performance.now() - from
      return result
    },
  )
  s.capture.close()
  const { book, about } = await s.prices
  const { state } = await filter
  if (!got?.read || !s.current()) return null
  const { read, tries, frame } = got
  const { img, scale } = frame
  const svg = renderRitual(read.rewards, read.grid, {
    width: img.width, height: img.height, book, currency: s.cfg.currency, caption: s.ctx.getLeague(), measure: canvasMeasure(), icons: currencyIcons(s.ctx.getPoeVersion()),
  })
  wireHover(s.ctx, s.showSvg(svg, scale), scale)
  if (state === 'on') s.warn(FILTER_WARNING)
  if (by.gain) void s.shift.set(by.gain === 1 ? null : { gain: by.gain }).catch(() => undefined)
  const log = [
    about,
    `${read.rewards.length} rewards, ${tries} captures; ${ms(performance.now() - start)}, of them reading ${ms(reading)}`,
    ...(by.note ? [`colours undone: ${by.note}`] : []),
    ...read.rewards.map(describe),
  ]
  return { log, frame, areas: [cellBox(read.grid, -1, -1, COLS + 2, ROWS + 2)] }
}
