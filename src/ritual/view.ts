/** Draws the prices: a label on every reward, and the box that lists them
 *  between the Ritual window and the inventory, as one SVG in frame px. */

import { type BoxSpec, captionOf, drawBox, type Icons, money } from '../core/box'
import { COLOR, el, type Measure, plate, svg, TOAST } from '../core/draw'
import { type Currency, formatValue, type PriceBook } from '../core/prices'
import { type Grid, COLS } from './grid'
import { label } from './label'
import type { Reward } from './rewards'
import { summarize } from './summary'

/** Where the inventory panel starts, from the window's right edge, and how far
 *  the Ritual window's frame reaches past its grid (as fractions of the height). */
const INVENTORY = 886 / 1440
const FRAME = 52 / 1440
/** Rows listed at most, in both lists; the rest are added up in one line. */
const ROWS_SHOWN = 20

/** Shown while the window is read, above its title, which the reading does not
 *  look at: a capture may include it. `center` is the window's middle in CSS px. */
export function drawPending(layer: HTMLElement, center: number): void {
  const box = el(`position:absolute;left:${center}px;top:9%;transform:translateX(-50%);display:flex;align-items:center;gap:10px;white-space:nowrap;color:${COLOR.rich};${TOAST}`)
  const spinner = el(`width:12px;height:12px;border-radius:50%;border:2px solid rgba(255,211,107,0.25);border-top-color:${COLOR.rich}`)
  // Runs on the compositor, so it keeps turning while the reading is busy.
  spinner.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: 700, iterations: Infinity })
  box.append(spinner, el('', 'Reading the rewards…'))
  layer.append(box)
}

export interface ViewOptions {
  /** The frame's size in px. */
  width: number
  height: number
  book: PriceBook
  currency: Currency
  /** Small print on the box (the league). */
  caption: string
  measure: Measure
  icons?: Icons
}

export function renderRitual(rewards: Reward[], grid: Grid, o: ViewOptions): string {
  return svg(o.width, o.height, [...rewards.map((r) => renderLabel(r, o)), renderList(rewards, grid, o)])
}

function renderLabel(r: Reward, o: ViewOptions): string {
  const { text, kind } = label(r, o.book, o.currency)
  const size = Math.max(10, Math.round(0.0098 * o.height))
  const { x, y, w, h } = r.box
  const wide = Math.ceil(o.measure(text, size, true) + size * 0.7)
  const high = Math.round(size * 1.3)
  return plate({ x: x + w / 2 - wide / 2, y: y + h - high, w: wide, h: high }, text, size, COLOR[kind])
}

/** The rewards to choose from first, then the deferred ones. */
function renderList(rewards: Reward[], grid: Grid, o: ViewOptions): string {
  const { book, currency, height, width } = o
  const lists = [
    { title: 'Not deferred', of: rewards.filter((r) => !r.deferred) },
    { title: 'Deferred', of: rewards.filter((r) => r.deferred) },
  ]
    .filter((p) => p.of.length)
    .map((p) => ({ title: p.title, s: summarize(p.of, book) }))
  if (!lists.some((l) => l.s.rows.length)) return ''
  const divine = book.rates.divine ?? Infinity
  const most = Math.max(...lists.map((l) => l.s.rows[0]?.value ?? 0))
  const spec: BoxSpec = {
    caption: captionOf(o.caption, book),
    sections: lists.map(({ title, s }, i) => {
      // A list may take the rows the other one leaves.
      const other = lists[1 - i]?.s.rows.length ?? 0
      const shown = Math.max(ROWS_SHOWN / 2, ROWS_SHOWN - other)
      const rest = s.rows.slice(shown)
      return {
        title,
        total: money(book, s.total, currency),
        note: [s.unpriced && `${s.unpriced} without a price`, s.unknown && `${s.unknown} not recognised`].filter(Boolean).join(' · ') || undefined,
        rows: s.rows.slice(0, shown).map((row) => ({
          cells: [
            { runs: money(book, row.value, currency, row.guess ? '≥ ' : ''), color: row.guess ? COLOR.guess : row.value >= divine ? COLOR.rich : COLOR.text, bold: true, right: true },
            { runs: [...(row.count > 1 ? [{ dim: `${row.count}x ` }] : []), row.name], flex: true },
          ],
          marks: row.rewards.map((r) => r.box),
          share: most ? row.value / most : 0,
          faded: row.grey,
        })),
        foot: rest.length ? [`${rest.length} more, ${formatValue(book, rest.reduce((n, r) => n + r.value, 0), currency)} together`] : [],
      }
    }),
  }
  // Between the window's frame and the inventory; never past the screen.
  const size = Math.max(11, Math.round(0.0118 * height))
  const left = grid.x + COLS * grid.pitch + FRAME * height
  const room = width - INVENTORY * height - left - size
  return drawBox(spec, (w) => ({ x: Math.max(0, Math.min(left + size * 0.5, width - w)), y: grid.y }), {
    size, measure: o.measure, icons: o.icons ?? {}, maxWidth: Math.max(size * 19, room), minWidth: Math.min(size * 19, room),
    minSize: Math.max(10, Math.round(0.0098 * height)),
  })
}
