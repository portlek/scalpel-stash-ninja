/** Draws the flips over the Currency Exchange window as one SVG in frame px. */

import { COLOR, esc, FONT, type Measure, svg } from '../core/draw'
import { HOVER } from '../core/hover'
import type { Box } from '../core/image'
import { type Currency, formatValue, type PriceBook } from '../core/prices'
import { type Flip, flipText, marginText } from './flips'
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
const GREEN = '#55c45a'
/** Rows in the list. */
const TOP = 12
/** From the tiles' right edge past the scroll bar and the window's frame, and
 *  from their left edge past its tabs (fractions of the frame's height). */
const FRAME = 48 / 1440
const TABS = 325 / 1440

const marginColor = (f: Flip) => (f.margin >= GOOD_MARGIN ? GREEN : COLOR.text)

/** The flips worth listing, by what they could bring in an hour: a large margin
 *  on something hardly traded is worth little. */
export function bestFlips(items: readonly Item[]): (Item & { match: { name: string }; flip: Flip })[] {
  return items
    .filter((i): i is Item & { match: { name: string; value: number }; flip: Flip } => !!i.match && !!i.flip && i.flip.margin >= MIN_MARGIN)
    .sort((a, b) => b.flip.margin * b.flip.volume - a.flip.margin * a.flip.volume)
}

const text = (x: number, y: number, s: string, size: number, color: string, more = '') =>
  `<text x="${Math.round(x)}" y="${Math.round(y)}" font-family="${FONT}" font-size="${size}" fill="${color}" ${more}>${esc(s)}</text>`

/** A line of text on a dark plate with its bottom right corner at (`right`, `bottom`). */
function plate(right: number, bottom: number, s: string, size: number, color: string, measure: Measure): string {
  const w = Math.ceil(measure(s, size, true) + size * 0.6)
  const h = Math.round(size * 1.25)
  return (
    `<rect x="${Math.round(right - w)}" y="${Math.round(bottom - h)}" width="${w}" height="${h}" rx="${Math.round(size * 0.2)}" fill="rgba(10,10,12,0.88)"/>` +
    text(right - w / 2, bottom - h * 0.2, s, size, color, 'font-weight="700" text-anchor="middle"')
  )
}

function renderTile({ tile, match, flip }: Item, book: PriceBook, currency: Currency, measure: Measure): string {
  const { x, y, w, h } = tile.box
  const size = Math.max(10, Math.round(h * 0.25))
  if (!match) return tile.text ? plate(x + h, y + h - 2, '?', size, COLOR.warn, measure) : ''
  const out: string[] = []
  const shown = flip && flip.margin >= MIN_MARGIN ? flip : null
  if (shown) out.push(plate(x + h, y + h - 2, marginText(shown.margin), size, marginColor(shown), measure))
  // At the bottom right, beside the name's last line, or below a short name.
  const label = shown ? flipText(shown) : formatValue(book, match.value, currency)
  const below = y + h - 2 - tile.end.y
  const room = below >= size * 0.8 ? w - h - 4 : x + w - 4 - tile.end.x
  let fit = size
  while (fit > 9 && measure(label, fit, true) + fit * 0.6 > room) fit--
  if (measure(label, fit, true) + fit * 0.6 <= room) out.push(plate(x + w - 3, y + h - 2, label, fit, COLOR.text, measure))
  // No room beside a long name: the list has it.
  return out.join('')
}

export interface RenderOptions {
  book: PriceBook
  currency: Currency
  /** Small print on the list (the league). */
  caption: string
}

export function renderFlips(items: Item[], width: number, height: number, measure: Measure, o: RenderOptions): string {
  const parts = items.map((i) => renderTile(i, o.book, o.currency, measure))
  parts.push(renderList(items, width, height, measure, o))
  return svg(width, height, parts)
}

function renderList(items: Item[], width: number, height: number, measure: Measure, o: RenderOptions): string {
  const size = Math.max(11, Math.round(height * 0.0125))
  const line = Math.round(size * 1.6)
  const pad = Math.round(size * 0.7)
  const gap = Math.round(size * 0.9)
  const best = bestFlips(items)
  const waiting = items.some((i) => i.match && i.flip === undefined)
  const rows = best.slice(0, TOP).map((i) => ({
    box: i.tile.box,
    color: marginColor(i.flip),
    cells: [marginText(i.flip.margin), i.match.name, flipText(i.flip), `${Math.round(i.flip.volume)} div/h`],
  }))
  const widths = [0, 1, 2, 3].map((c) => Math.ceil(Math.max(0, ...rows.map((r) => measure(r.cells[c], size, c === 0)))))
  const small = Math.round(size * 0.85)
  const head = [
    { s: `Stash Ninja · ${o.caption}`, size: small, color: COLOR.dim, bold: false },
    { s: 'Best flips', size: Math.round(size * 1.15), color: COLOR.rich, bold: true },
  ]
  const foot = waiting
    ? ['Looking up the rates…']
    : [...(rows.length ? [] : [items.some((i) => i.flip) ? 'No difference worth a flip here.' : 'No exchange rates for these items.']), 'Averages of past trades, not live offers: an order', 'at these rates may wait. Gold fees not included.']
  const boxW = Math.max(widths.reduce((a, b) => a + b, 0) + 3 * gap, ...head.map((h) => measure(h.s, h.size, h.bold)), ...foot.map((s) => measure(s, small, false))) + 2 * pad
  const boxH = (head.length + rows.length + foot.length) * line + 2 * pad
  const boxes: Box[] = items.map((i) => i.tile.box)
  const left = Math.min(...boxes.map((b) => b.x)) - TABS * height
  const right = Math.max(...boxes.map((b) => b.x + b.w)) + FRAME * height
  // Beside the window, where there is room; else over its tabs.
  const x = Math.round(right + boxW <= width ? right : left - boxW >= 0 ? left - boxW : Math.max(0, left))
  const y = Math.round(Math.max(0, Math.min(Math.min(...boxes.map((b) => b.y)), height - boxH)))
  const out = [
    `<rect ${HOVER.box}="1" x="${x}" y="${y}" width="${Math.ceil(boxW)}" height="${boxH}" rx="${Math.round(size * 0.4)}" fill="rgba(14,14,16,0.92)" stroke="#3a3d44" stroke-width="1"/>`,
  ]
  let top = y + pad
  for (const h of head) {
    out.push(text(x + pad, top + size, h.s, h.size, h.color, h.bold ? 'font-weight="700"' : ''))
    top += line
  }
  rows.forEach((r, k) => {
    const ry = top - line * 0.18
    const at = [0, widths[0] + gap, widths[0] + widths[1] + 2 * gap, widths[0] + widths[1] + widths[2] + 3 * gap]
    const colors = [r.color, COLOR.text, COLOR.text, COLOR.dim]
    out.push(
      `<line x1="${x + pad * 0.5}" x2="${x + boxW - pad * 0.5}" y1="${ry}" y2="${ry}" stroke="rgba(255,255,255,0.09)" stroke-width="1"/>`,
      `<g ${HOVER.row}="${k}"><rect x="${x + 1}" y="${ry}" width="${boxW - 2}" height="${line}" fill="transparent" pointer-events="all"/>` +
        r.cells.map((s, c) => text(x + pad + at[c], top + size, s, size, colors[c], c === 0 ? 'font-weight="700"' : '')).join('') +
        '</g>',
      `<g ${HOVER.highlight}="${k}" style="display:none"><rect x="${r.box.x - 2}" y="${r.box.y - 2}" width="${r.box.w + 4}" height="${r.box.h + 4}" rx="4" ` +
        `fill="rgba(255,211,107,0.12)" stroke="${COLOR.rich}" stroke-width="3"/></g>`,
    )
    top += line
  })
  for (const s of foot) {
    out.push(text(x + pad, top + size, s, small, COLOR.dim))
    top += line
  }
  return out.join('')
}
