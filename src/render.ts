/** Drawing the prices over the stash as one SVG in frame pixels. */

import type { Box } from './detect'
import type { StashItem, Summary } from './analyze'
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
export function renderPending(boxes: Box[], width: number, height: number, caption: string): string {
  const parts = boxes.map(
    (b) => `<rect x="${b.x + 1}" y="${b.y + 1}" width="${b.w - 2}" height="${b.h - 2}" fill="none" stroke="${COLOR.pending}" stroke-width="2" stroke-dasharray="4 3"/>`,
  )
  if (boxes.length) {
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

/** A label at the bottom of every priced cell, and the summary beside the stash. */
export function renderPrices(
  items: StashItem[],
  summary: Summary,
  cell: number,
  width: number,
  height: number,
  measure: Measure,
  opt: RenderOptions,
): string {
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

  if (opt.showSummary && items.length) {
    parts.push(renderSummary(items, summary, width, height, measure, opt))
  }
  return svg(width, height, parts)
}

/** How many of the most valuable stacks the summary lists. */
const TOP = 8

function renderSummary(items: StashItem[], s: Summary, width: number, height: number, measure: Measure, opt: RenderOptions): string {
  const size = Math.max(11, Math.round(height * 0.014))
  const line = Math.round(size * 1.45)
  const pad = Math.round(size * 0.7)
  const right = Math.max(opt.panelRight, ...items.map((i) => i.box.x + i.box.w))
  const top = Math.min(...items.map((i) => i.box.y))
  const total = (s.ambiguous > 0 ? '≥ ' : '') + formatValue(opt.book, s.total, opt.currency)
  const rows: { text: string; color: string; bold: boolean; size: number }[] = [
    { text: `Stash Ninja · ${opt.caption}`, color: COLOR.dim, bold: false, size: Math.round(size * 0.85) },
    { text: `Total ${total}`, color: COLOR.rich, bold: true, size: Math.round(size * 1.15) },
    { text: `${s.priced} priced · ${s.unknown} not recognised`, color: COLOR.dim, bold: false, size },
  ]
  for (const it of s.top.slice(0, TOP)) {
    const name = it.status === 'ambiguous' ? `${it.names[0]} (or ${it.names.length - 1} more)` : it.names[0]
    rows.push({
      text: `${formatValue(opt.book, it.total ?? 0, opt.currency)}  ${it.count}x ${name}`,
      color: it.status === 'ambiguous' ? COLOR.ambiguous : COLOR.text,
      bold: false,
      size,
    })
  }
  const boxW = Math.round(Math.max(...rows.map((r) => measure(r.text, r.size, r.bold))) + pad * 2)
  const boxH = rows.length * line + pad * 2
  // Beside the stash panel; if there is no room, over its top-right corner.
  let x = right + Math.round(size * 1.5)
  if (x + boxW > width) x = Math.max(0, right - boxW)
  const y = Math.max(0, Math.min(top, height - boxH))
  const out = [
    `<rect x="${x}" y="${y}" width="${boxW}" height="${boxH}" rx="${Math.round(size * 0.4)}" fill="rgba(14,14,16,0.92)" stroke="#3a3d44" stroke-width="1"/>`,
  ]
  rows.forEach((r, i) => {
    out.push(textLine(x + pad, y + pad + line * i + r.size, r.text, r.size, r.color, r.bold))
  })
  return out.join('')
}
