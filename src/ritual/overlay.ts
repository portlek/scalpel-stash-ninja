/** Prices the rewards in the Ritual window. */

import type { Frame } from '../core/capture'
import { currencyIcons } from '../core/currency-icons'
import { canvasMeasure } from '../core/draw'
import { wireHover } from '../core/hover'
import type { Rgba } from '../core/image'
import type { PriceBook } from '../core/prices'
import type { Spot } from '../core/spot'
import { redraw } from '../core/redraw'
import { digitTemplates, ritualIcons } from '../data'
import { ms, type Report, type Session } from '../session'
import { moveBox } from '../settings'
import { readRitualFilter } from './filter'
import { cellBox, COLS, ROWS } from './grid'
import type { Reading, Reward } from './rewards'
import { type Steady, steadyReading } from './steady'
import { RitualReader } from './tone'
import { renderPartial, renderRitual } from './view'

export const FILTER_WARNING =
  'Your item filter is applied to the Ritual window: rewards it hides are greyed out, and some cannot be priced exactly. ' +
  'See the Stash Ninja tab to turn it off.'

let reader: RitualReader | null = null

/** For the log: what was read, and how sure the matches are. */
function describe(r: Reward): string {
  const near = r.matches.slice(0, 2).map((m) => `${m.icon.items[0].name} ${m.distance.toFixed(2)}`)
  return `${r.col},${r.row} ${r.w}x${r.h}${r.unique ? ' unique' : ''}${r.grey ? ' grey' : ''}${r.deferred ? ' deferred' : ''} ${r.count}x ${r.items.length ? '' : 'not recognised '}(${near.join(', ')})`
}

/** `first` shows the window; more frames are taken until one is sure to show
 *  all of it. */
export async function priceRitual(s: Session, first: Frame): Promise<Report | null> {
  const start = performance.now()
  await s.busy('Reading the rewards…')
  const filter = readRitualFilter(s.ctx)
  reader ??= new RitualReader(ritualIcons())
  const known = await s.shift.get()
  reader.start(known && 'gain' in known ? known.gain : undefined)
  const by = reader
  let reading = 0
  let unread: Frame | null = first
  const icons = currencyIcons(s.ctx.getPoeVersion())
  const measure = canvasMeasure()
  const view = ({ width, height }: Rgba, book: PriceBook) => ({ width, height, book, currency: s.cfg.currency, caption: s.ctx.getLeague(), measure, icons, spot: s.cfg.boxSpots.ritual })
  const show = (svg: string, scale: number, onMove?: (to: Spot) => void) => wireHover(s.ctx, s.showSvg(svg, scale), scale, { onMove })

  // The box fills up while the rewards are read, and never loses any: a frame
  // can be read more than once.
  let book: PriceBook | null = null
  s.prices.then((p) => (book = p.book), () => undefined)
  let best: Reading | null = null
  let busy = 'Reading the rewards…'
  const named = (r: Reading | null) => r?.rewards.filter((x) => x.items.length).length ?? 0
  const drawing = redraw(() => {
    const svg = best && book && s.current() && renderPartial(best.rewards, best.grid, view(first.img, book), busy)
    if (svg) show(svg, first.scale)
  })
  const offer = (r: Reading | null) => {
    if (!r || named(r) <= named(best)) return
    best = { grid: r.grid, rewards: [...r.rewards] }
    drawing.ask()
  }
  let got: Steady | null
  try {
    got = await steadyReading(
      async () => {
        const frame = unread ?? (await s.capture.fresh())
        unread = null
        return s.current() ? frame : null
      },
      async (img) => {
        const from = performance.now()
        const steps = by.steps(img, digitTemplates(img.height))
        for (;;) {
          const step = steps.next()
          offer(step.value)
          if (step.done) {
            busy = 'Checking once more…'
            reading += performance.now() - from
            return step.value
          }
          await drawing.breathe()
          if (!s.current()) return null
        }
      },
    )
  } finally {
    drawing.stop()
  }
  s.capture.close()
  const { book: prices, about } = await s.prices
  const { state } = await filter
  if (!got?.read || !s.current()) return null
  const { read, tries, frame } = got
  const draw = () => {
    show(renderRitual(read.rewards, read.grid, view(frame.img, prices)), frame.scale, (to) => {
      moveBox(s.ctx, s.cfg, 'ritual', to)
      if (!s.current()) return
      draw()
      if (state === 'on') s.warn(FILTER_WARNING)
    })
  }
  draw()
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
