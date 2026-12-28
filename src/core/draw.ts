/** What the overlays of all windows are drawn with: HTML in CSS px, or SVG in frame px. */

export const FONT = "'Segoe UI', Arial, sans-serif"

export const COLOR = {
  text: '#e8e6e3',
  /** Worth a divine or more. */
  rich: '#ffd36b',
  /** The picture fits several items: a lower bound, or a range. */
  guess: '#8fc7ff',
  warn: '#ff9a3c',
  dim: '#9aa0a8',
  pending: '#8a8f98',
}

export function el(style: string, text = ''): HTMLDivElement {
  const div = document.createElement('div')
  div.style.cssText = style
  div.textContent = text
  return div
}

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
