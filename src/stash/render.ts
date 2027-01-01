/** Drawing the prices over the stash and the inventory as one SVG in frame pixels. */

import { type BoxSpec, captionOf, drawBox, type Icons, money } from '../core/box'
import { COLOR, esc, FONT, type Measure, plate, svg } from '../core/draw'
import type { Box } from '../core/image'
import { type Currency, formatValue, type PriceBook } from '../core/prices'
import { inventoryEdge, mount, type Place, placeAt, type Spots, stashEdge, type Ui, windowEdges } from '../core/spot'
import type { StashItem, Summary } from './analyze'
import { gridRect } from './inventory'

/** Thin outlines on the cells found, while their prices are being read. */
export function renderPending(panels: Box[][], width: number, height: number, caption: string): string {
  const parts = panels.flat().map(outline)
  for (const boxes of panels) {
    const size = Math.max(11, Math.round(height * 0.014))
    const top = Math.min(...boxes.map((b) => b.y))
    const left = Math.min(...boxes.map((b) => b.x))
    parts.push(textLine(left, top - size * 0.6, caption, size, COLOR.dim, false))
  }
  return svg(width, height, parts)
}

const outline = (b: Box) =>
  `<rect x="${b.x + 1}" y="${b.y + 1}" width="${b.w - 2}" height="${b.h - 2}" fill="none" stroke="${COLOR.dim}" stroke-width="2" stroke-dasharray="4 3"/>`

function textLine(x: number, y: number, text: string, size: number, color: string, bold: boolean): string {
  return (
    `<text x="${Math.round(x)}" y="${Math.round(y)}" font-family="${FONT}" font-size="${size}" font-weight="${bold ? 700 : 400}" fill="${color}" ` +
    `stroke="rgba(0,0,0,0.9)" stroke-width="${Math.max(2, Math.round(size / 4))}" paint-order="stroke">${esc(text)}</text>`
  )
}

export interface RenderOptions {
  book: PriceBook
  currency: Currency
  /** Stacks worth less than this (base currency) get no label. */
  minLabel: number
  showUnknown: boolean
  showSummary: boolean
  icons?: Icons
  /** Small print above the summary (the league). */
  caption: string
  /** Right edge of the stash panel in frame px: the summary goes beside it. */
  panelRight: number
  /** The interface the panels are placed by; a mouse's when left out. */
  ui?: Ui
  /** Where the summary was dragged to. */
  spots?: Spots
}

/** The items of one open panel. */
export interface Section {
  panel: 'stash' | 'inventory'
  items: StashItem[]
  /** Cells whose item is still being read. */
  waiting?: Box[]
  summary: Summary
  /** Side of one of its cells in frame px. */
  cell: number
}

/** A label at the bottom of every cell, and the summary beside the
 *  stash, with a total for each panel. */
export function renderPrices(
  sections: Section[],
  width: number,
  height: number,
  measure: Measure,
  opt: RenderOptions,
): string {
  const parts = sections.flatMap((s) => renderLabels(s, measure, opt))
  parts.push(...sections.flatMap((s) => (s.waiting ?? []).map(outline)))
  const shown = sections.filter((s) => s.items.length + (s.waiting?.length ?? 0))
  if (opt.showSummary && shown.length) parts.push(renderSummary(shown, width, height, measure, opt))
  return svg(width, height, parts)
}

function renderLabels({ items, cell }: Section, measure: Measure, opt: RenderOptions): string[] {
  const parts: string[] = []
  const size = Math.max(10, Math.round(cell * 0.24))
  const divine = opt.book.rates.divine ?? Infinity
  for (const it of items) {
    const { x, y, w, h } = it.box
    let text: string
    let color: string
    if (it.total === null) {
      if (!opt.showUnknown) continue
      text = it.status === 'unpriced' ? '–' : '?'
      color = COLOR.warn
    } else {
      if (it.total < opt.minLabel) continue
      text = (it.status === 'ambiguous' ? '≥' : '') + formatValue(opt.book, it.total, opt.currency)
      color = it.status === 'ambiguous' ? COLOR.guess : it.total >= divine ? COLOR.rich : COLOR.text
    }
    // Shrink long labels to the cell width.
    const fit = Math.min(size, Math.floor((size * (w - 4)) / Math.max(1, measure(text, size, true))))
    const boxH = Math.round(fit * 1.3)
    parts.push(plate({ x: x + 1, y: y + h - boxH - 1, w: w - 2, h: boxH }, text, fit, color))
  }
  return parts
}

/** How many of the most valuable items the summary lists. */
const TOP = 8

const TITLE = { stash: 'Stash', inventory: 'Inventory' }

/** One box for all panels: the overlay can take the mouse in one area only. */
function renderSummary(sections: Section[], width: number, height: number, measure: Measure, opt: RenderOptions): string {
  const { book, currency } = opt
  const size = Math.max(11, Math.round(height * 0.0135))
  const divine = book.rates.divine ?? Infinity
  const most = Math.max(...sections.map((s) => s.summary.top[0]?.total ?? 0))
  const left = sections.reduce((n, s) => n + (s.waiting?.length ?? 0), 0)
  const all = sections.reduce((n, s) => n + s.items.length, left)
  const spec: BoxSpec = {
    caption: captionOf(opt.caption, book),
    busy: left ? `Pricing… ${all - left} of ${all}` : undefined,
    sections: sections.map(({ panel, summary: s }) => ({
      title: TITLE[panel],
      total: money(book, s.total, currency, s.ambiguous > 0 ? '≥ ' : ''),
      note: [`${s.priced} priced`, s.unpriced && `${s.unpriced} no price`, s.unknown && `${s.unknown} not recognised`].filter(Boolean).join(' · '),
      rows: s.top.slice(0, TOP).map((t) => {
        const guess = t.status === 'ambiguous'
        const more = guess ? ` (or ${t.names.length - 1} more)` : t.stacks.length > 1 ? ` (${t.stacks.length} stacks)` : ''
        return {
          cells: [
            { runs: money(book, t.total, currency, guess ? '≥ ' : ''), color: guess ? COLOR.guess : t.total >= divine ? COLOR.rich : COLOR.text, bold: true, right: true },
            { runs: [{ dim: `${t.count}x ` }, t.names[0] + more], color: guess ? COLOR.guess : COLOR.text, flex: true },
          ],
          marks: t.stacks.map((st) => st.box),
          share: most ? t.total / most : 0,
        }
      }),
    })),
  }
  const away = Math.round(size * 1.5)
  const grid = gridRect(width, height, opt.ui)
  const cells = [...sections[0].items.map((i) => i.box), ...(sections[0].waiting ?? [])]
  const frame = { width, height }
  const byStash = sections[0].panel === 'stash'
  const homes = [...(byStash ? [stashEdge(frame, opt.ui)] : []), inventoryEdge(frame, opt.ui), ...windowEdges(frame)]
  const place: Place = (w, h) => {
    let y = Math.max(0, Math.min(...cells.map((b) => b.y), height - h))
    // With the inventory open, above the height of its grid: a Titan's extra
    // cells are left of the grid, and the box would keep the mouse from them.
    if (sections.some((s) => s.panel === 'inventory')) y = Math.max(0, Math.min(y, grid.y - away - h))
    if (!byStash) return mount(inventoryEdge(frame, opt.ui), w, y, frame, () => 0)
    const last = Math.max(...cells.map((b) => b.x + b.w))
    const edge = stashEdge(frame, opt.ui)
    // The panel is wider than it should be: beside its last item.
    if (last > edge.x && last + away + w <= width) return { x: last + away, y }
    // On the stash panel's edge; if there is no room, over its top-right corner.
    return mount(edge, w, y, frame, () => Math.max(0, Math.max(opt.panelRight, last) - w))
  }
  return drawBox(spec, placeAt(opt.spots?.[sections[0].panel], homes, frame, place), { size, measure, homes, icons: opt.icons ?? {} })
}
