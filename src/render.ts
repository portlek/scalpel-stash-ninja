/** Drawing the prices over the stash and the inventory as one SVG in frame pixels. */

import type { Box } from './detect'
import type { ItemTotal, StashItem, Summary } from './analyze'
import { gridRect } from './inventory'
import { type Currency, formatValue, type PriceBook } from './prices'

export const COLOR = {
  text: '#e8e6e3',
  /** A stack worth a divine or more. */
  rich: '#ffd36b',
  /** A lower bound: the icon is shared by several items. */
  ambiguous: '#8fc7ff',
  unknown: '#ff9a3c',
  dim: '#9aa0a8',
  pending: '#8a8f98',
}

/** Text width in px for a font size and weight. */
export type Measure = (text: string, size: number, bold: boolean) => number

const FONT = "'Segoe UI', Arial, sans-serif"

/** Canvas text measurement (browser). */
export function canvasMeasure(): Measure {
  const g = document.createElement('canvas').getContext('2d')!
  return (text, size, bold) => {
    g.font = `${bold ? 700 : 400} ${size}px ${FONT}`
    return g.measureText(text).width
  }
}

/** A rough measure without a canvas (tests). */
export const roughMeasure: Measure = (text, size, bold) => text.length * size * (bold ? 0.6 : 0.55)

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function svg(width: number, height: number, parts: string[]): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${parts.join('')}</svg>`
}

/** Thin outlines on the cells found, while their prices are being read. */
export function renderPending(panels: Box[][], width: number, height: number, caption: string): string {
  const parts = panels.flat().map(
    (b) => `<rect x="${b.x + 1}" y="${b.y + 1}" width="${b.w - 2}" height="${b.h - 2}" fill="none" stroke="${COLOR.pending}" stroke-width="2" stroke-dasharray="4 3"/>`,
  )
  for (const boxes of panels) {
    const size = Math.max(11, Math.round(height * 0.014))
    const top = Math.min(...boxes.map((b) => b.y))
    const left = Math.min(...boxes.map((b) => b.x))
    parts.push(textLine(left, top - size * 0.6, caption, size, COLOR.pending, false))
  }
  return svg(width, height, parts)
}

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
  /** Small print above the summary (the league). */
  caption: string
  /** Right edge of the stash panel in frame px: the summary goes beside it. */
  panelRight: number
}

/** The items of one open panel. */
export interface Section {
  panel: 'stash' | 'inventory'
  items: StashItem[]
  summary: Summary
  /** Side of one of its cells in frame px. */
  cell: number
}

/** A label at the bottom of every priced cell, and the summary beside the
 *  stash, with a total for each panel. */
export function renderPrices(
  sections: Section[],
  width: number,
  height: number,
  measure: Measure,
  opt: RenderOptions,
): string {
  const parts = sections.flatMap((s) => renderLabels(s, measure, opt))
  const shown = sections.filter((s) => s.items.length)
  if (opt.showSummary && shown.length) parts.push(renderSummary(shown, width, height, measure, opt))
  return svg(width, height, parts)
}

function renderLabels({ items, cell }: Section, measure: Measure, opt: RenderOptions): string[] {
  const parts: string[] = []
  const size = Math.max(10, Math.round(cell * 0.24))
  const divine = opt.book.rates.divine ?? Infinity
  for (const it of items) {
    const { x, y, w, h } = it.box
    if (it.total === null) {
      if (opt.showUnknown) {
        const q = it.status === 'unpriced' ? '–' : '?'
        parts.push(textLine(x + w - size * 0.75, y + h - size * 0.35, q, size, COLOR.unknown, true))
      }
      continue
    }
    if (it.total < opt.minLabel) continue
    const text = (it.status === 'ambiguous' ? '≥' : '') + formatValue(opt.book, it.total, opt.currency)
    const color = it.status === 'ambiguous' ? COLOR.ambiguous : it.total >= divine ? COLOR.rich : COLOR.text
    // Shrink long labels to the cell width.
    const fit = Math.min(size, Math.floor((size * (w - 4)) / Math.max(1, measure(text, size, true))))
    const boxH = Math.round(fit * 1.25)
    const by = y + h - boxH - 1
    parts.push(
      `<rect x="${x + 1}" y="${by}" width="${w - 2}" height="${boxH}" rx="${Math.round(fit * 0.2)}" fill="rgba(10,10,12,0.82)"/>`,
      `<text x="${x + w / 2}" y="${by + boxH * 0.8}" text-anchor="middle" font-family="${FONT}" font-size="${fit}" font-weight="700" fill="${color}">${esc(text)}</text>`,
    )
  }
  return parts
}

/** How many of the most valuable items the summary lists. */
const TOP = 8

/** Markers the overlay wires up for hovering (see overlay.ts): the summary
 *  box, each item row, and each row's cell highlights. */
export const HOVER = {
  box: 'data-summary',
  row: 'data-row',
  highlight: 'data-highlight',
  /** Fill of a hovered row. */
  rowFill: 'rgba(255,255,255,0.08)',
}

const DIVIDER = 'rgba(255,255,255,0.09)'

const TITLE = { stash: 'Stash', inventory: 'Inventory' }

/** One box for all panels: the overlay can take the mouse in one area only. */
function renderSummary(sections: Section[], width: number, height: number, measure: Measure, opt: RenderOptions): string {
  const size = Math.max(11, Math.round(height * 0.014))
  const line = Math.round(size * 1.55)
  const pad = Math.round(size * 0.7)
  type Row = { text: string; color: string; bold: boolean; size: number; item?: ItemTotal }
  const caption: Row = { text: `Stash Ninja · ${opt.caption}`, color: COLOR.dim, bold: false, size: Math.round(size * 0.85) }
  const blocks: Row[][] = sections.map(({ panel, summary: s }) => [
    {
      text: `${TITLE[panel]} ${s.ambiguous > 0 ? '≥ ' : ''}${formatValue(opt.book, s.total, opt.currency)}`,
      color: COLOR.rich,
      bold: true,
      size: Math.round(size * 1.15),
    },
    {
      text: [`${s.priced} priced`, s.unpriced && `${s.unpriced} no price`, s.unknown && `${s.unknown} not recognised`].filter(Boolean).join(' · '),
      color: COLOR.dim,
      bold: false,
      size,
    },
    ...s.top.slice(0, TOP).map((t): Row => {
      const name = t.status === 'ambiguous' ? `${t.names[0]} (or ${t.names.length - 1} more)` : t.names[0]
      const stacks = t.stacks.length > 1 ? ` (${t.stacks.length} stacks)` : ''
      return {
        text: `${formatValue(opt.book, t.total, opt.currency)}  ${t.count}x ${name}${stacks}`,
        color: t.status === 'ambiguous' ? COLOR.ambiguous : COLOR.text,
        bold: false,
        size,
        item: t,
      }
    }),
  ])
  const rows = [caption, ...blocks.flat()]
  const gap = Math.round(line * 0.5)
  const boxW = Math.round(Math.max(...rows.map((r) => measure(r.text, r.size, r.bold))) + pad * 2)
  const boxH = rows.length * line + (blocks.length - 1) * gap + pad * 2
  const away = Math.round(size * 1.5)
  const grid = gridRect(width, height)
  let x: number
  let y = Math.max(0, Math.min(...sections[0].items.map((i) => i.box.y), height - boxH))
  if (sections[0].panel === 'stash') {
    // Beside the stash panel; if there is no room, over its top-right corner.
    const right = Math.max(opt.panelRight, ...sections[0].items.map((i) => i.box.x + i.box.w))
    x = right + away
    if (x + boxW > width) x = Math.max(0, right - boxW)
  } else x = Math.max(0, grid.x - away - boxW)
  // With the inventory open, above the height of its grid: a Titan's extra
  // cells are left of the grid, and the box would keep the mouse from them.
  if (sections.some((s) => s.panel === 'inventory')) y = Math.max(0, Math.min(y, grid.y - away - boxH))
  const out = [
    `<rect ${HOVER.box}="1" x="${x}" y="${y}" width="${boxW}" height="${boxH}" rx="${Math.round(size * 0.4)}" fill="rgba(14,14,16,0.92)" stroke="#3a3d44" stroke-width="1"/>`,
  ]
  const lineAt = (yy: number, color: string) =>
    `<line x1="${x + pad * 0.5}" x2="${x + boxW - pad * 0.5}" y1="${yy}" y2="${yy}" stroke="${color}" stroke-width="1"/>`
  const glow = Math.max(2, Math.round(size / 5))
  let rowTop = y + pad
  const text = (r: Row) => textLine(x + pad, rowTop + r.size, r.text, r.size, r.color, r.bold)
  out.push(text(caption))
  rowTop += line
  let k = 0
  blocks.forEach((block, b) => {
    if (b > 0) {
      out.push(lineAt(rowTop + gap * 0.3, 'rgba(255,255,255,0.3)'))
      rowTop += gap
    }
    block.forEach((r, i) => {
      const ry = rowTop - line * 0.18
      if (r.item) {
        // A hover area, a divider above it, and the cells to highlight when
        // the row is hovered.
        out.push(lineAt(ry, block[i - 1].item ? DIVIDER : 'rgba(255,255,255,0.18)'))
        out.push(
          `<g ${HOVER.row}="${k}"><rect x="${x + 1}" y="${ry}" width="${boxW - 2}" height="${line}" fill="transparent" pointer-events="all"/>${text(r)}</g>`,
        )
        const cells = r.item.stacks.map(
          (st) =>
            `<rect x="${st.box.x - glow}" y="${st.box.y - glow}" width="${st.box.w + 2 * glow}" height="${st.box.h + 2 * glow}" rx="${glow * 2}" ` +
            `fill="rgba(255,211,107,0.16)" stroke="${COLOR.rich}" stroke-width="${glow}"/>`,
        )
        out.push(`<g ${HOVER.highlight}="${k}" style="display:none">${cells.join('')}</g>`)
        k++
      } else out.push(text(r))
      rowTop += line
    })
  })
  return out.join('')
}
