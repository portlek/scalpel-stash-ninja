/** What the overlays of all windows are drawn with: HTML in CSS px, or SVG in frame px. */

import type { Box } from './image'

export const FONT = "'Segoe UI', Arial, sans-serif"

/** Scalpel's design tokens, so that what is drawn follows the theme picked in
 *  Scalpel; with the default theme's values for where there are none. The two
 *  that say something about a price are the same in every theme. */
export const COLOR = {
  text: 'var(--text, #e0d8cc)',
  dim: 'var(--text-dim, #9e9480)',
  accent: 'var(--accent, #c8a96e)',
  accentDim: 'var(--accent-dim, rgba(200, 169, 110, 0.3))',
  warn: 'var(--warn, #e67e22)',
  good: 'var(--match-hover, #55c45a)',
  panel: 'var(--bg-solid-translucent, rgba(23, 24, 33, 0.95))',
  card: 'var(--bg-card, #23232e)',
  border: 'var(--border, rgba(56, 56, 77, 0.5))',
  /** Worth a divine or more. */
  rich: '#ffc83c',
  /** The picture fits several items: a lower bound, or a range. */
  guess: '#8fc7ff',
}

export function el(style: string, text = ''): HTMLDivElement {
  const div = document.createElement('div')
  div.style.cssText = style
  div.textContent = text
  return div
}

/** CSS of a short message over the game, framed as the box is (box.ts). */
export const TOAST =
  `padding:8px 14px;background:${COLOR.panel};border:1px solid ${COLOR.border};border-radius:var(--radius, 10px);font:600 13px/1.4 ${FONT}`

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

/** The outline of a box, its corners round except on the side that is mounted. */
export function outline(x: number, y: number, w: number, h: number, r: number, mounted?: 'left' | 'right'): string {
  const left = mounted === 'left' ? 0 : r
  const right = mounted === 'right' ? 0 : r
  const turn = (by: number, dx: number, dy: number) => (by ? `a${by} ${by} 0 0 1 ${dx * by} ${dy * by}` : '')
  return `M${x} ${y + left}${turn(left, 1, -1)}H${x + w - right}${turn(right, 1, 1)}V${y + h - right}${turn(right, -1, 1)}H${x + left}${turn(left, -1, -1)}Z`
}

/** A price on an item: a dark plate `box` with `text` in its middle, edged in
 *  the text's colour where that says something about the price. */
export function plate({ x, y, w, h }: Box, text: string, size: number, color: string): string {
  const edge = color === COLOR.rich || color === COLOR.guess ? `stroke="${color}" stroke-opacity="0.5"` : `stroke="${COLOR.border}"`
  return (
    `<rect x="${(x + 0.5).toFixed(1)}" y="${(y + 0.5).toFixed(1)}" width="${(w - 1).toFixed(1)}" height="${(h - 1).toFixed(1)}" rx="${Math.round(size * 0.25)}" fill="${COLOR.panel}" ${edge} stroke-width="1"/>` +
    `<text x="${(x + w / 2).toFixed(1)}" y="${(y + h / 2 + size * 0.36).toFixed(1)}" text-anchor="middle" font-family="${FONT}" font-size="${size}" font-weight="700" fill="${color}">${esc(text)}</text>`
  )
}

/** The "refresh" arrow, turning around (`x`, `y`). Each drawing goes on where
 *  the last one was, so that it does not jump when results are added. */
export function turning(x: number, y: number, r: number, color: string = COLOR.accent): string {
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
