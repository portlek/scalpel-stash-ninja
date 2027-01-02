/**
 * Tells the digits of PoE's stack sizes apart by templates of the game's own
 * digits, instead of a general-purpose OCR engine.
 *
 * The game draws the digits in one font, white with a dark outline, over
 * whatever the icon shows there. A template holds, per pixel, how much it is
 * stroke and how much outline; elsewhere (the icon, the holes of 0 and 8
 * past their outline) it does not care. A digit shape matches a template
 * where its stroke pixels are bright and its outline pixels dark. The
 * outline is what holds when the icon behind is as white as the digit (HDR
 * clips it so), and it tells apart shapes one of which contains the other:
 * an 8 has stroke where a 3 has outline.
 *
 * Finding the digit shapes is the caller's (see count.ts); this only says
 * which digit a shape is.
 */

import type { Box, Rgba } from './image'

/** One digit as drawn at the reference frame height: its stroke's bounding
 *  box plus a RING px margin. */
export interface DigitTemplate {
  digit: number
  w: number
  h: number
  /** Per pixel, row by row: how much it is stroke (0-1). */
  ink: number[]
  /** Per pixel: how much it is outline (0-1); 0 away from the stroke. */
  ring: number[]
}

export interface TemplateSet {
  /** Frame height the templates were taken at. */
  height: number
  /** Several per digit are fine (drawn at different sizes or weights). */
  templates: DigitTemplate[]
}

/** How a shape matched: the best digit, its score and the best other
 *  digit's (0-1, see agreement). */
export interface Classified {
  digit: number
  score: number
  second: number
}

/** The templates' margin around the stroke's bounding box. */
const RING = 2
/** Scales tried around the frame's: captures and screenshots of one
 *  resolution draw the digits a few percent apart. */
const SCALES = [0.92, 0.96, 1, 1.04]
/** A shape can be wider than its digit, joined to the icon, but hardly
 *  narrower: a template whose stroke is wider than the shape by more than
 *  `px` loses `cost` (a 1 lies in a 4). */
const WIDER = { px: 2, cost: 0.12 }
/** How far (px) a template is moved around the shape's top-left. */
const SLACK = 2

/** A template resampled for one scale. */
interface Sized {
  digit: number
  scale: number
  w: number
  h: number
  ink: Float32Array
  ring: Float32Array
  inkSum: number
  ringSum: number
}

function resample(t: DigitTemplate, s: number): Sized {
  const w = Math.max(3, Math.round(t.w * s))
  const h = Math.max(3, Math.round(t.h * s))
  const ink = new Float32Array(w * h)
  const ring = new Float32Array(w * h)
  // Bilinear, sampling the template at each output pixel's centre.
  const at = (src: number[], x: number, y: number) => {
    const x0 = Math.max(0, Math.min(t.w - 1, Math.floor(x)))
    const y0 = Math.max(0, Math.min(t.h - 1, Math.floor(y)))
    const x1 = Math.min(t.w - 1, x0 + 1)
    const y1 = Math.min(t.h - 1, y0 + 1)
    const fx = Math.max(0, Math.min(1, x - x0))
    const fy = Math.max(0, Math.min(1, y - y0))
    const a = src[y0 * t.w + x0] * (1 - fx) + src[y0 * t.w + x1] * fx
    const b = src[y1 * t.w + x0] * (1 - fx) + src[y1 * t.w + x1] * fx
    return a * (1 - fy) + b * fy
  }
  let inkSum = 0
  let ringSum = 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sx = ((x + 0.5) * t.w) / w - 0.5
      const sy = ((y + 0.5) * t.h) / h - 0.5
      ink[y * w + x] = at(t.ink, sx, sy)
      ring[y * w + x] = at(t.ring, sx, sy)
      inkSum += ink[y * w + x]
      ringSum += ring[y * w + x]
    }
  }
  return { digit: t.digit, scale: s, w, h, ink, ring, inkSum, ringSum }
}

/** The templates of a set, resampled for frames of one height and for one size
 *  of the game's font. */
export class TemplateReader {
  private readonly sized: Sized[]
  private readonly maxW: number
  private readonly maxH: number
  private readonly others = new Map<string, TemplateReader>()

  constructor(
    private readonly set: TemplateSet,
    private readonly height: number,
    /** How large the game draws the digits, against the templates. */
    readonly font = 1,
    scales: readonly number[] = SCALES,
  ) {
    const base = (height / set.height) * font
    this.sized = scales.flatMap((k) => set.templates.map((t) => resample(t, base * k)))
    this.maxW = Math.max(...this.sized.map((t) => t.w))
    this.maxH = Math.max(...this.sized.map((t) => t.h))
  }

  /** The same templates at another size of the font; `rough`: at that size
   *  alone, which takes a quarter of the time to compare. */
  atFont(font: number, rough = false): TemplateReader {
    if (font === this.font && !rough) return this
    const key = `${font} ${rough}`
    let other = this.others.get(key)
    if (!other) this.others.set(key, (other = new TemplateReader(this.set, this.height, font, rough ? [1] : SCALES)))
    return other
  }

  /**
   * Which digit the shape whose stroke spans `rect` in `img` is. `white` is
   * the brightest value `img` holds (below 255 in a frame mapped back from
   * HDR clipping). Every template, at every scale, is tried with its top a
   * pixel or two from the shape's, and from its left edge along its width (a
   * shape joined to the icon reaches past its digit); the best agreement
   * wins. There is always an answer: the scores tell how sure it is.
   */
  classify(img: Rgba, rect: Box, white = 255): Classified {
    // The area around the shape, as stroke-ness and outline-ness.
    const ax = rect.x - RING - SLACK - 1
    const ay = rect.y - RING - SLACK - 2
    const aw = rect.w + this.maxW + 2 * (RING + SLACK) + 4
    const ah = Math.max(rect.h, this.maxH) + 2 * (RING + SLACK) + 6
    const ink = new Float32Array(aw * ah)
    const dark = new Float32Array(aw * ah)
    const lo = 0.45 * white
    const span = 0.35 * white
    for (let y = 0; y < ah; y++) {
      for (let x = 0; x < aw; x++) {
        const sx = ax + x
        const sy = ay + y
        if (sx < 0 || sy < 0 || sx >= img.width || sy >= img.height) continue
        const o = (sy * img.width + sx) * 4
        const mn = Math.min(img.data[o], img.data[o + 1], img.data[o + 2])
        const mx = Math.max(img.data[o], img.data[o + 1], img.data[o + 2])
        ink[y * aw + x] = Math.max(0, Math.min(1, (mn - lo) / span))
        dark[y * aw + x] = Math.max(0, Math.min(1, (90 - mx) / 50))
      }
    }
    // Agreement of template `t` with its top-left at (x, y): the stroke-ness
    // under its stroke and the outline-ness under its outline, each as a
    // share of the template's, and how much of the stroke under the template
    // it covers (a 3 laid over an 8 covers only part of it), averaged.
    const agreement = (t: Sized, x: number, y: number) => {
      if (x < 0 || y < 0 || x + t.w > aw || y + t.h > ah) return 0
      let si = 0
      let sr = 0
      let all = 0
      for (let j = 0; j < t.h; j++) {
        const row = (y + j) * aw + x
        const trow = j * t.w
        for (let i = 0; i < t.w; i++) {
          const v = ink[row + i]
          si += t.ink[trow + i] * v
          sr += t.ring[trow + i] * dark[row + i]
          all += v
        }
      }
      const covered = all > 0 ? Math.min(1, si / all) : 0
      return (si / t.inkSum + sr / t.ringSum + covered) / 3
    }
    const best = new Map<number, number>()
    const x0 = rect.x - ax - RING
    const y0 = rect.y - ay - RING
    for (const t of this.sized) {
      const x1 = Math.max(x0 + SLACK, x0 + rect.w - (t.w - 2 * RING) + SLACK)
      for (let y = y0 - SLACK - 1; y <= y0 + SLACK + 1; y++) {
        for (let x = x0 - SLACK; x <= x1; x++) {
          const v = agreement(t, x, y) - (t.w - 2 * RING * t.scale > rect.w + WIDER.px ? WIDER.cost : 0)
          if (v > (best.get(t.digit) ?? 0)) best.set(t.digit, v)
        }
      }
    }
    const ranked = [...best].sort((a, b) => b[1] - a[1])
    return { digit: ranked[0]?.[0] ?? 0, score: ranked[0]?.[1] ?? 0, second: ranked[1]?.[1] ?? 0 }
  }
}
