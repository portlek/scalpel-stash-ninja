/**
 * Reads the stack size PoE prints in the top-left corner of a stash cell:
 * thick white digits with a dark outline, drawn over the icon. Bright parts
 * of the icon are told apart from digits by that outline, size and position;
 * only the digit shapes are handed to the OCR engine, as black on white.
 */

import type { Box } from './detect'
import type { TemplateReader } from './digits/read'
import type { Rgba } from './signature'

/** The part of a cell the stack size can occupy (fractions of the cell). */
const AREA = { w: 0.85, h: 0.45 }
/** Pixels at least this bright in every channel can be digit strokes. */
const INK = 190
/** In a second pass, dimmer pixels joined to strokes are strokes too: thin
 *  digits (1-2 px wide in some captures) break apart at INK alone, but the
 *  dimmer pixels can also join a digit to a bright part of the icon. */
const INK_WEAK = 155
/** In that pass a digit is still mostly bright pixels; an edge of the icon
 *  joined up through dimmer ones is not. */
const STRONG_SHARE = 0.6
/** Outline pixels are darker than this in every channel. */
const OUTLINE = 75
/** Upscaling before OCR: tesseract reads 20-40 px tall digits best. */
const SCALE = 3

interface Glyph {
  x0: number
  y0: number
  x1: number
  y1: number
  pixels: number[]
}

export interface Glyphs {
  glyphs: Glyph[]
  /** Width of the corner area the pixel indices of the glyphs refer to. */
  cw: number
}

/** White blobs in the corner of `box` that look like digits, left to right.
 *  `weak`: grow strokes into dimmer pixels too (see INK_WEAK). `white`: the
 *  frame's brightest value (see readCount); the brightness thresholds scale
 *  with it. */
export function findGlyphs(img: Rgba, box: Box, weak = false, white = 255): Glyphs {
  const ink = (INK * white) / 255
  const inkWeak = (INK_WEAK * white) / 255
  const cw = Math.max(1, Math.round(box.w * AREA.w))
  const ch = Math.max(1, Math.round(box.h * AREA.h))
  const at = (x: number, y: number) => {
    const sx = box.x + x
    const sy = box.y + y
    if (sx < 0 || sy < 0 || sx >= img.width || sy >= img.height) return null
    const o = (sy * img.width + sx) * 4
    return [img.data[o], img.data[o + 1], img.data[o + 2]]
  }
  const isOutline = (x: number, y: number) => {
    const p = at(x, y)
    return !!p && Math.max(p[0], p[1], p[2]) < OUTLINE
  }
  const mask = new Uint8Array(cw * ch)
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const p = at(x, y)
      const m = p ? Math.min(p[0], p[1], p[2]) : 0
      if (m >= ink) mask[y * cw + x] = 1
      else if (weak && m >= inkWeak) mask[y * cw + x] = 3
    }
  }
  const bright = mask.slice()
  const glyphs: Glyph[] = []
  const stack: number[] = []
  for (let s = 0; s < cw * ch; s++) {
    if (mask[s] !== 1) continue
    mask[s] = 2
    stack.push(s)
    const g: Glyph = { x0: cw, y0: ch, x1: -1, y1: -1, pixels: [] }
    let edge = 0
    let dark = 0
    let strong = 0
    while (stack.length) {
      const p = stack.pop()!
      const x = p % cw
      const y = (p - x) / cw
      g.pixels.push(p)
      if (bright[p] === 1) strong++
      g.x0 = Math.min(g.x0, x)
      g.x1 = Math.max(g.x1, x)
      g.y0 = Math.min(g.y0, y)
      g.y1 = Math.max(g.y1, y)
      // 8-connected: anti-aliasing can leave diagonal-only joins in a stroke.
      // Not across the outline, though: a diagonal step between two outline
      // pixels leaves the digit (in HDR the icon next to it is as white).
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= cw || ny >= ch) continue
          const q = ny * cw + nx
          if (mask[q] === 1 || mask[q] === 3) {
            if (dx && dy && isOutline(x + dx, y) && isOutline(x, y + dy)) continue
            mask[q] = 2
            stack.push(q)
          } else if (mask[q] === 0 && Math.abs(dx) + Math.abs(dy) === 1) {
            // Look two pixels out, past the anti-aliased rim, for the outline.
            const o = at(x + 2 * dx, y + 2 * dy)
            edge++
            if (o && Math.max(o[0], o[1], o[2]) < OUTLINE) dark++
          }
        }
      }
    }
    const h = g.y1 - g.y0 + 1
    const w = g.x1 - g.x0 + 1
    // Digit height is about a quarter of the cell; the outline surrounds it.
    if (h < 0.15 * box.h || h > 0.36 * box.h || w > 0.3 * box.w) continue
    if (g.y0 > 0.14 * box.h) continue
    if (edge === 0 || dark / edge < 0.3) continue
    if (strong < STRONG_SHARE * g.pixels.length) continue
    glyphs.push(g)
  }
  glyphs.sort((a, b) => a.x0 - b.x0)
  // The number starts at the left edge; its digits follow with small gaps,
  // their tops lined up with the first one's: an edge of the icon beside
  // them, outlined and white as they are in HDR, is not. (Bottoms can differ:
  // a digit's foot can run into the icon below it.)
  const run: Glyph[] = []
  const level = Math.max(2, 0.06 * box.h)
  for (const g of glyphs) {
    if (!run.length) {
      if (g.x0 > 0.25 * box.w) break
      run.push(g)
    } else if (g.x0 <= run[run.length - 1].x1 && run.length > 1) {
      // Two shapes over each other: one is a piece of the icon. The digit
      // is the one level with the first.
      if (Math.abs(g.y0 - run[0].y0) < Math.abs(run[run.length - 1].y0 - run[0].y0)) run[run.length - 1] = g
    } else if (g.x0 - run[run.length - 1].x1 <= 0.09 * box.w && Math.abs(g.y0 - run[0].y0) <= level) run.push(g)
    else break
  }
  return { glyphs: run, cw }
}

/** White margins tried around the digits, in output px: tesseract drops some
 *  lone digits with a thin margin and some short numbers with a wide one. */
export const MARGINS: readonly [number, number][] = [
  [10, 10],
  [70, 40],
  [30, 20],
]

/** The digits of `box` as black on white, upscaled, with `margin` [x, y]
 *  around them; null when the cell shows no number. `digits` is how many
 *  digit shapes were found, to check the OCR result against. */
export function digitImage(
  img: Rgba,
  box: Box,
  margin: readonly [number, number] = MARGINS[0],
  found: Glyphs = digitShapes(img, box),
): (Rgba & { digits: number }) | null {
  const { glyphs, cw } = found
  if (!glyphs.length) return null
  const [padX, padY] = margin
  const x0 = glyphs[0].x0
  const x1 = glyphs[glyphs.length - 1].x1
  const y0 = Math.min(...glyphs.map((g) => g.y0))
  const y1 = Math.max(...glyphs.map((g) => g.y1))
  const W = (x1 - x0 + 1) * SCALE + 2 * padX
  const H = (y1 - y0 + 1) * SCALE + 2 * padY
  const data = new Uint8ClampedArray(W * H * 4).fill(255)
  for (const g of glyphs) {
    for (const p of g.pixels) {
      const x = (p % cw) - x0
      const y = Math.floor(p / cw) - y0
      for (let dy = 0; dy < SCALE; dy++) {
        for (let dx = 0; dx < SCALE; dx++) {
          const o = ((padY + y * SCALE + dy) * W + padX + x * SCALE + dx) * 4
          data[o] = data[o + 1] = data[o + 2] = 0
        }
      }
    }
  }
  return { width: W, height: H, data, digits: glyphs.length }
}

/** Recognises one line of digits; resolves to the raw text. */
export type DigitReader = (img: Rgba) => Promise<string>

/** Parses OCR output into a stack size: the first run of digits, or null. */
export function parseCount(text: string): number | null {
  const m = text.replace(/[oO]/g, '0').replace(/[lI|]/g, '1').match(/\d+/)
  if (!m) return null
  const n = Number(m[0])
  return n > 0 && n < 100000 ? n : null
}

/** The digit shapes of `box` (`white` as in readCount): of the two passes
 *  (bright pixels only, and dimmer ones joined to them), the one that finds
 *  more shapes. A digit that falls apart at the bright pixels alone is lost
 *  or too small; on a tie the bright pass is kept, where a digit cannot take
 *  in the icon. */
export function digitShapes(img: Rgba, box: Box, white = 255): Glyphs {
  const strong = findGlyphs(img, box, false, white)
  const weak = findGlyphs(img, box, true, white)
  return weak.glyphs.length > strong.glyphs.length ? weak : strong
}

/** Parses OCR output of one digit shape: the digit, or null. */
export function parseDigit(text: string): number | null {
  const t = text.replace(/[oO]/g, '0').replace(/[lI|]/g, '1').replace(/\s/g, '')
  return /^\d$/.test(t) ? Number(t) : null
}

/** Stack size of the item in `box`: 1 when the cell shows no number. Each
 *  digit is its own shape, so a reading with as many digits as shapes is
 *  trusted; otherwise the next margin is tried, then each digit on its own
 *  (tesseract reads some repeated digits, "11", as one). `white` is the
 *  brightest value `img` can hold: below 255 in an HDR frame mapped back from
 *  its clipping (see Calibration.white), where the white digits come out as
 *  dim as that and their anti-aliased edges dimmer still. */
export async function readCount(img: Rgba, box: Box, read: DigitReader, white = 255, found: Glyphs = digitShapes(img, box, white)): Promise<number> {
  if (!found.glyphs.length) return 1
  let fallback: number | null = null
  for (const margin of MARGINS) {
    const digits = digitImage(img, box, margin, found)!
    const n = parseCount(await read(digits))
    if (n !== null && String(n).length === digits.digits) return n
    fallback ??= n
  }
  if (found.glyphs.length > 1) {
    let text = ''
    for (const g of found.glyphs) {
      let digit: number | null = null
      for (const margin of MARGINS) {
        const n = parseDigit(await read(digitImage(img, box, margin, { glyphs: [g], cw: found.cw })!))
        if (n !== null) {
          digit = n
          break
        }
      }
      if (digit === null) {
        text = ''
        break
      }
      text += digit
    }
    if (text) return Number(text)
  }
  return fallback ?? 1
}

/** A digit told apart by templates is trusted from this score, this far
 *  ahead of the runner-up. */
export const SURE = { score: 0.7, margin: 0.04 }
/** A shape after the first digit that matches no template better than this is
 *  a piece of the icon (the rim of a rune, as white and outlined as a digit in
 *  HDR) and ends the number. On the captures and screenshots in testdata/,
 *  such pieces score up to 0.58 and later digits from 0.62. */
const NOT_A_DIGIT = 0.6

/** Stack size of the item in `box`, its digit shapes told apart by digit
 *  templates instead of an OCR engine: 1 when the cell shows no number.
 *  `found` are the shapes taken for digits, to read again where not `sure`. */
export function readCountByTemplates(img: Rgba, box: Box, reader: TemplateReader, white = 255): { count: number; sure: boolean; found: Glyphs } {
  const found = digitShapes(img, box, white)
  if (!found.glyphs.length) return { count: 1, sure: true, found }
  // A shape joined to the icon can reach under a neighbouring digit, which
  // is a shape of its own: each shape spans only what no narrower shape over
  // it does, and the digits are read in that order.
  const spans = found.glyphs.map((g) => {
    let x0 = g.x0
    let x1 = g.x1
    for (const h of found.glyphs) {
      if (h === g || h.x1 - h.x0 >= g.x1 - g.x0 || h.x1 < x0 || h.x0 > x1) continue
      if (h.x0 <= x0 + 2) x0 = Math.max(x0, h.x1 + 1)
      else if (h.x1 >= x1 - 2) x1 = Math.min(x1, h.x0 - 1)
    }
    return { g, x0, x1 }
  })
  let text = ''
  let sure = true
  const digits: Glyph[] = []
  for (const { g, x0, x1 } of spans.filter((s) => s.x1 - s.x0 >= 2).sort((a, b) => a.x0 - b.x0)) {
    const c = reader.classify(img, { x: box.x + x0, y: box.y + g.y0, w: x1 - x0 + 1, h: g.y1 - g.y0 + 1 }, white)
    if (text && c.score < NOT_A_DIGIT) break
    digits.push(g)
    text += c.digit
    if (c.score < SURE.score || c.score - c.second < SURE.margin) sure = false
  }
  const count = Number(text)
  const kept = { glyphs: digits, cw: found.cw }
  return count ? { count, sure, found: kept } : { count: 1, sure: false, found: kept }
}
