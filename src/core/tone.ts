/**
 * Colour shifts between what the game draws and what a capture shows. With HDR
 * on, the game's white is several times as bright as an 8-bit capture's: in
 * linear light every colour shows `gain` times as bright, and what ends up
 * above the capture's white is clipped. One number describes the whole shift;
 * the stash and the Ritual window read it off the item background, the runes
 * list off its plates.
 */

import type { Box, Rgba } from './image'

export const linear = (v: number) => {
  const c = v / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
export const srgb = (l: number) => {
  const c = Math.min(1, l)
  return 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
}

/** Frame values from this up may be clipped: anything brighter than the
 *  capture's white shows as its white. */
export const CLIPPED = 250

/** Game value to frame value under `gain`. */
export function throughGain(gain: number): Uint8Array {
  return Uint8Array.from({ length: 256 }, (_, v) => Math.round(srgb(gain * linear(v))))
}

/** Frame value to game value under `gain`. Clipped values could be anything
 *  from where the clipping starts up: they are ramped to the middle of that,
 *  so the white of the stack sizes stays apart from the greys below it. */
export function undoGain(gain: number): Uint8Array {
  const out = Uint8Array.from({ length: 256 }, (_, v) => Math.round(srgb(linear(v) / gain)))
  const top = out[CLIPPED - 1]
  const mid = (top + 255) / 2
  for (let v = CLIPPED; v < 256; v++) out[v] = Math.round(top + ((mid - top) * (v - CLIPPED + 1)) / (256 - CLIPPED))
  return out
}

/** Per channel (r, g, b), frame value to game value. */
export type Curve = [Uint8Array, Uint8Array, Uint8Array]

export function applyCurve(img: Rgba, curve: Curve): Rgba {
  const data = new Uint8ClampedArray(img.data.length)
  for (let o = 0; o < data.length; o += 4) {
    data[o] = curve[0][img.data[o]]
    data[o + 1] = curve[1][img.data[o + 1]]
    data[o + 2] = curve[2][img.data[o + 2]]
    data[o + 3] = img.data[o + 3]
  }
  return { width: img.width, height: img.height, data }
}

/** A range of item background colours: max(r, g) at most `rg`, blue from
 *  `b0` to `b1` and at least `gap` above max(r, g). */
export interface Navy {
  rg: number
  b0: number
  b1: number
  gap: number
}

/** The item background with default display settings: navy around (3, 4, 28),
 *  blue well above red and green, all dark. */
export const NAVY: Navy = { rg: 14, b0: 18, b1: 60, gap: 14 }

export function isItemBg(r: number, g: number, b: number, n: Navy = NAVY): boolean {
  const rg = Math.max(r, g)
  return b >= n.b0 && b <= n.b1 && rg <= n.rg && b - rg >= n.gap
}

/** Gains a frame can have. Around 1 its colours pass for the game's own; below
 *  `min` and above `max`, too little of an icon would be left. */
const GAIN = { min: 0.4, dark: 0.77, bright: 1.3, max: 14 }
/** A gain leaves black black: this share of a panel under one is darker than
 *  BLACK (0.5% and up in the captures of issue #1). With the black level
 *  raised (a limited RGB range, brightness) there is none. */
const BLACK = 6
const BLACK_SHARE = 0.001
/** The blue of the item background with default display settings. */
const NAVY_BLUE = 28

/**
 * Gains `img` may have, likeliest first, by the blue of its item background.
 * A gain spreads the navy's red and green (0 to 3 as drawn) over 0 to 40, so
 * the navy is no longer one flat shade; its blue stays within a few values,
 * well above them. Pixels are counted by their blue, those only that are navy
 * once the gain that blue stands for is undone. None when the frame's black
 * is not black, as another shift leaves it (see stash/calibrate.ts); an area with
 * next to no black to tell by does not need it (`needsBlack`).
 */
export function gainCandidates(img: Rgba, area: Box, needsBlack = true): number[] {
  const gainOf = (b: number) => linear(b) / linear(NAVY_BLUE)
  const undo: (Uint8Array | null)[] = Array.from({ length: 256 }, (_, b) => {
    const g = gainOf(b)
    return g >= GAIN.min && g <= GAIN.max && (g <= GAIN.dark || g >= GAIN.bright) ? Uint8Array.from({ length: 256 }, (_, v) => Math.round(srgb(linear(v) / g))) : null
  })
  const counts = new Float64Array(256)
  let black = 0
  for (let y = area.y; y < area.y + area.h; y++) {
    for (let x = area.x; x < area.x + area.w; x++) {
      const o = (y * img.width + x) * 4
      const b = img.data[o + 2]
      if (Math.max(img.data[o], img.data[o + 1], b) <= BLACK) black++
      const lut = undo[b]
      if (lut && isItemBg(lut[img.data[o]], lut[img.data[o + 1]], lut[b])) counts[b]++
    }
  }
  if (needsBlack && black < BLACK_SHARE * area.w * area.h) return []
  const R = 4
  const peaks: { b: number; n: number }[] = []
  for (let b = 0; b < 256; b++) {
    let n = 0
    let sum = 0
    for (let k = Math.max(0, b - R); k <= Math.min(255, b + R); k++) {
      n += counts[k]
      sum += k * counts[k]
    }
    if (n) peaks.push({ b: sum / n, n })
  }
  peaks.sort((p, q) => q.n - p.n)
  const out: { b: number; n: number }[] = []
  for (const p of peaks) {
    if (out.length >= 3 || p.n < 0.1 * peaks[0].n) break
    if (out.every((q) => Math.abs(q.b - p.b) > 2 * R)) out.push(p)
  }
  return out.map((p) => gainOf(p.b))
}
