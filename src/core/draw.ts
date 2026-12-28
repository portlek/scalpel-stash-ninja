/** What the overlays of all windows are drawn with: HTML in CSS px, or SVG in frame px. */

import type { Box } from './image'

export const FONT = "'Segoe UI', Arial, sans-serif"

/** Headings: the nearest to the game's own letters that every PC has. */
export const TITLE_FONT = "'Palatino Linotype', Palatino, 'Book Antiqua', Georgia, serif"

export const COLOR = {
  text: '#ece5d8',
  /** Worth a divine or more. */
  rich: '#ffd36b',
  /** The picture fits several items: a lower bound, or a range. */
  guess: '#8fc7ff',
  warn: '#ff9a3c',
  dim: '#a59c8c',
  pending: '#8a8f98',
}

export function el(style: string, text = ''): HTMLDivElement {
  const div = document.createElement('div')
  div.style.cssText = style
  div.textContent = text
  return div
}

/** CSS of a short message over the game, framed as the box is (box.ts). */
export const TOAST =
  'padding:9px 14px;background:linear-gradient(#211b14,#0c0a08);border:2px solid #9a7a42;outline:1px solid rgba(201,164,92,0.35);outline-offset:-6px;' +
  `box-shadow:0 0 0 2px rgba(0,0,0,0.5);font:600 14px/1.4 ${FONT}`

/** Text width in px for a font size and weight. */
export type Measure = (text: string, size: number, bold: boolean) => number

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

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function svg(width: number, height: number, parts: string[]): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${parts.join('')}</svg>`
}

/** A price on an item: a dark plate `box` with `text` in its middle, edged in
 *  gold where it is worth a divine or more. */
export function plate({ x, y, w, h }: Box, text: string, size: number, color: string): string {
  const edge = color === COLOR.rich ? 'rgba(255,211,107,0.6)' : color === COLOR.guess ? 'rgba(143,199,255,0.45)' : 'rgba(255,240,210,0.16)'
  return (
    `<rect x="${(x + 0.5).toFixed(1)}" y="${(y + 0.5).toFixed(1)}" width="${(w - 1).toFixed(1)}" height="${(h - 1).toFixed(1)}" rx="${Math.round(size * 0.2)}" fill="rgba(12,10,8,0.86)" stroke="${edge}" stroke-width="1"/>` +
    `<text x="${(x + w / 2).toFixed(1)}" y="${(y + h / 2 + size * 0.36).toFixed(1)}" text-anchor="middle" font-family="${FONT}" font-size="${size}" font-weight="700" fill="${color}">${esc(text)}</text>`
  )
}

/** The "refresh" arrow, turning around (`x`, `y`). Each drawing goes on where
 *  the last one was, so that it does not jump when results are added. */
export function turning(x: number, y: number, r: number, color: string = COLOR.rich): string {
  const at = Math.round((performance.now() % 1000) * 0.36)
  const n = (v: number) => (v * r).toFixed(1)
  // Three quarters of a circle and a bit, with its head at the end.
  return (
    `<g data-busy="1" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g>` +
    `<animateTransform attributeName="transform" type="rotate" from="${at}" to="${at + 360}" dur="1s" repeatCount="indefinite"/>` +
    `<path d="M${n(0.87)} ${n(0.5)}A${r} ${r} 0 1 1 ${n(0.87)} ${n(-0.5)}" fill="none" stroke="${color}" stroke-width="${n(0.28)}"/>` +
    `<path d="M${n(0.35)} ${n(-0.2)}L${n(1.39)} ${n(-0.8)}L${n(1.27)} ${n(0.2)}Z" fill="${color}"/></g></g>`
  )
}
