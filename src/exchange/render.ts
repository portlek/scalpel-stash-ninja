/** Draws the flips over the Currency Exchange window as one SVG in frame px. */

import { type BoxSpec, captionOf, drawBox, type Icons, type Run } from '../core/box'
import { COLOR, type Measure, plate, svg } from '../core/draw'
import type { Box } from '../core/image'
import { type Currency, formatValue, type PriceBook } from '../core/prices'
import { type Home, mount, type Place, placeAt, type Spot, windowEdges } from '../core/spot'
import { amountText, type Flip, flipText, marginText, type Quote } from './flips'
import type { FlipSort } from '../settings'
import type { Tile } from './read'

export interface Item {
  tile: Tile
  /** The poe.ninja name and price; null when the text matches none. */
  match: { name: string; value: number } | null
  /** Undefined while its rates are being looked up, null when there are none. */
  flip: Flip | null | undefined
}

/** Less than this is no flip: the rates are not that exact. */
export const MIN_MARGIN = 0.05
/** From here on a margin is drawn in green. */
const GOOD_MARGIN = 0.2
/** Rows in the list. */
const TOP = 12
/** From the tiles' right edge past the scroll bar and the window's frame, and
 *  from their left edge past its tabs (fractions of the frame's height). */
const FRAME = 48 / 1440
const TABS = 325 / 1440

const marginColor = (f: Flip) => (f.margin >= GOOD_MARGIN ? COLOR.good : COLOR.text)

/** What the flips are ordered by. At first by what they could bring in an hour:
 *  a large margin on something hardly traded is worth little. */
const WORTH: Record<FlipSort, (f: Flip) => number> = {
  best: (f) => f.margin * f.volume,
  profit: (f) => f.margin,
  volume: (f) => f.volume,
}

/** The flips worth listing. */
export function bestFlips(items: readonly Item[], sort: FlipSort = 'best'): (Item & { match: { name: string }; flip: Flip })[] {
  return items
    .filter((i): i is Item & { match: { name: string; value: number }; flip: Flip } => !!i.match && !!i.flip && i.flip.margin >= MIN_MARGIN)
    .sort((a, b) => WORTH[sort](b.flip) - WORTH[sort](a.flip))
}

/** A label with its bottom right corner at (`right`, `bottom`). */
function label(right: number, bottom: number, s: string, size: number, color: string, measure: Measure): string {
  const w = Math.ceil(measure(s, size, true) + size * 0.6)
  const h = Math.round(size * 1.3)
  return plate({ x: right - w, y: bottom - h, w, h }, s, size, color)
}

function renderTile({ tile, match, flip }: Item, book: PriceBook, currency: Currency, measure: Measure): string {
  const { x, y, w, h } = tile.box
  const size = Math.max(10, Math.round(h * 0.25))
  if (!match) return tile.text ? label(x + h, y + h - 2, '?', size, COLOR.warn, measure) : ''
  const out: string[] = []
  const shown = flip && flip.margin >= MIN_MARGIN ? flip : null
  if (shown) out.push(label(x + h, y + h - 2, marginText(shown.margin), size, marginColor(shown), measure))
  // At the bottom right, beside the name's last line, or below a short name.
  const what = shown ? flipText(shown) : formatValue(book, match.value, currency)
  const below = y + h - 2 - tile.end.y
  const room = below >= size * 0.8 ? w - h - 4 : x + w - 4 - tile.end.x
  let fit = size
  while (fit > size * 0.8 && measure(what, fit, true) + fit * 0.6 > room) fit--
  if (measure(what, fit, true) + fit * 0.6 <= room) out.push(label(x + w - 3, y + h - 2, what, fit, COLOR.text, measure))
  // No room beside a long name: the list has it.
  return out.join('')
}

export interface RenderOptions {
  book: PriceBook
  currency: Currency
  icons?: Icons
  /** Small print on the list (the league). */
  caption: string
  /** What is still being done: more items or rates are to come. */
  busy?: string
  sort?: FlipSort
  /** Where the list was dragged to. */
  spot?: Spot
}

export function renderFlips(items: Item[], width: number, height: number, measure: Measure, o: RenderOptions): string {
  const parts = items.map((i) => renderTile(i, o.book, o.currency, measure))
  parts.push(renderList(items, width, height, measure, o))
  return svg(width, height, parts)
}

function renderList(items: Item[], width: number, height: number, measure: Measure, o: RenderOptions): string {
  const sort = o.sort ?? 'best'
  const best = bestFlips(items, sort)
  const by = (name: string, to: FlipSort) => ({ name, sort: to, active: sort === to })
  const busy = o.busy ?? (items.some((i) => i.match && i.flip === undefined) ? 'Looking up the rates…' : undefined)
  const empty = items.some((i) => i.flip) ? 'No difference worth a flip here.' : 'No exchange rates for these items.'
  const quote = (q: Quote): Run[] => [amountText(q), { unit: q.unit }]
  const spec: BoxSpec = {
    caption: captionOf(o.caption, o.book),
    busy,
    sections: [
      {
        title: 'Best flips',
        note: [
          'Buy it with one currency, sell it for the other.',
          ...(best.length ? [sort === 'best' ? 'By profit × volume. Click Profit or Volume to sort.' : `By ${sort}. Click it again for the best of both.`] : []),
        ],
        columns: [by('Profit', 'profit'), 'Item', 'Buy for', 'Sell for', 'Per item', by('Volume', 'volume')],
        rows: best.slice(0, TOP).map(({ tile, match, flip }) => ({
          cells: [
            { runs: [marginText(flip.margin)], color: marginColor(flip), bold: true, right: true },
            { runs: [match.name], flex: true },
            { runs: quote(flip.buy), right: true },
            { runs: quote(flip.sell), right: true },
            { runs: [`+${formatValue(o.book, flip.sell.value - flip.buy.value, o.currency)}`], color: marginColor(flip), right: true },
            { runs: [{ dim: `${Math.round(flip.volume)} div/h` }], right: true },
          ],
          marks: [tile.box],
          share: WORTH[sort](flip) / WORTH[sort](best[0].flip),
        })),
        foot: busy
          ? ['Averages of past trades, not live offers.']
          : [...(best.length ? [] : [empty]), 'Averages of past trades, not live offers: an order', 'at these rates may wait. Gold fees not included.'],
      },
    ],
  }
  const boxes: Box[] = items.map((i) => i.tile.box)
  const left = Math.min(...boxes.map((b) => b.x)) - TABS * height
  const right = Math.max(...boxes.map((b) => b.x + b.w)) + FRAME * height
  const frame = { width, height }
  const after: Home = { edge: 'after', x: right, side: 'left' }
  const before: Home = { edge: 'before', x: left, side: 'right' }
  const homes = [after, before, ...windowEdges(frame)]
  const place: Place = (w, h) => {
    // Beside the window, where there is room; else over its tabs.
    const y = Math.max(0, Math.min(Math.min(...boxes.map((b) => b.y)), height - h))
    const at = mount(after, w, y, frame, () => 0)
    return at.on ? at : mount(before, w, y, frame, () => Math.max(0, left))
  }
  const size = Math.max(11, Math.round(height * 0.0125))
  // Smaller letters rather than a list over the items, unless there is hardly any room.
  const room = Math.max(width - right, left)
  return drawBox(spec, placeAt(o.spot, homes, frame, place), { size, measure, homes, icons: o.icons ?? {}, ...(room > size * 30 && { maxWidth: Math.floor(room), minSize: Math.max(10, Math.round(height * 0.0098)) }) })
}
