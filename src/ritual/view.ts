/** Draws the prices: a label on every reward, and the box that lists them
 *  between the Ritual window and the inventory, as one SVG in frame px. */

import { type BoxSpec, captionOf, drawBox, type Icons, money } from '../core/box'
import { COLOR, type Measure, plate, svg } from '../core/draw'
import { type Currency, formatValue, type PriceBook } from '../core/prices'
import { type Home, inventoryEdge, mount, placeAt, type Spot, windowEdges } from '../core/spot'
import { type Grid, COLS, ROWS } from './grid'
import { label } from './label'
import type { Reward } from './rewards'
import { summarize } from './summary'

/** Where the inventory panel starts, from the window's right edge, and how far
 *  the Ritual window's frame reaches past its grid (as fractions of the height). */
const INVENTORY = 886 / 1440
const FRAME = 52 / 1440
/** Rows listed at most, in both lists; the rest are added up in one line. */
const ROWS_SHOWN = 20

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
  /** Where the list was dragged to. */
  spot?: Spot
}

/** The list alone, while the window is still captured: what is drawn over the
 *  rewards would be in the next capture. Null where there is no room for the
 *  list beside them. */
export function renderPartial(rewards: Reward[], grid: Grid, o: ViewOptions, busy: string): string | null {
  const list = renderList(rewards, grid, o, busy)
  return list && svg(o.width, o.height, [list])
}

export function renderRitual(rewards: Reward[], grid: Grid, o: ViewOptions): string {
  return svg(o.width, o.height, [...rewards.map((r) => renderLabel(r, o)), renderList(rewards, grid, o) ?? ''])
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
function renderList(rewards: Reward[], grid: Grid, o: ViewOptions, busy?: string): string | null {
  const { book, currency, height, width } = o
  const lists = [
    { title: 'Not deferred', of: rewards.filter((r) => !r.deferred) },
    { title: 'Deferred', of: rewards.filter((r) => r.deferred) },
  ]
    .filter((p) => p.of.length)
    .map((p) => ({ title: p.title, s: summarize(p.of, book) }))
  if (!lists.some((l) => l.s.rows.length)) return null
  const divine = book.rates.divine ?? Infinity
  const most = Math.max(...lists.map((l) => l.s.rows[0]?.value ?? 0))
  const spec: BoxSpec = {
    caption: captionOf(o.caption, book),
    busy,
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
          marks: busy ? [] : row.rewards.map((r) => r.box),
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
  const after: Home = { edge: 'after', x: left, side: 'left' }
  const homes = [after, { edge: 'before', x: grid.x - FRAME * height, side: 'right' } as Home, inventoryEdge(o), ...windowEdges(o)]
  const place = placeAt(o.spot, homes, o, (w) => mount(after, w, grid.y, o, () => Math.max(0, width - w)))
  let covers = false
  const box = drawBox(spec, (w, h) => {
    const at = place(w, h)
    // The grid, and the column before it, where it is looked for too.
    const beside = at.x >= grid.x + (COLS + 0.25) * grid.pitch || at.x + w <= grid.x - 1.25 * grid.pitch
    const clear = at.y >= grid.y + (ROWS + 0.25) * grid.pitch || at.y + h <= grid.y - 0.25 * grid.pitch
    covers = !beside && !clear
    return at
  }, {
    size, measure: o.measure, homes, icons: o.icons ?? {}, maxWidth: Math.max(size * 19, room), minWidth: Math.min(size * 19, room),
    minSize: Math.max(10, Math.round(0.0098 * height)),
  })
  return busy && covers ? null : box
}
