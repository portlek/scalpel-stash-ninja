/**
 * HDR seen through an 8-bit capture. With HDR on, the game's white is several
 * times as bright as the capture's: in linear light every colour shows `gain`
 * times as bright, and what ends up above the capture's white is clipped. One
 * number describes the whole shift, so a single recognised item is enough to
 * read it off a frame, where the general fit in calibrate.ts needs several.
 *
 * Icons are compared as such a frame shows them, not the frame as the icons
 * show: most of a bright icon is clipped, and clipping cannot be undone, but
 * an icon can be clipped the same way. That has to happen before the icon is
 * averaged down to a signature (a pixel half white, half dark does not
 * average to what the clipped average would), hence the finer icons.
 */

import { type Box, isItemBg } from './detect'
import type { IconGroup } from './identify'
import { coarse, ITEM_BG, type Rgba } from './signature'

const linear = (v: number) => {
  const c = v / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
const srgb = (l: number) => {
  const c = Math.min(1, l)
  return 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
}

/** Gains a frame can have: below, its colours pass for the game's own; above,
 *  nothing of an icon would be left unclipped. */
const GAIN = { min: 1.3, max: 14 }
/** Frame values from this up may be clipped. */
const CLIPPED = 250
/** A gain leaves black black: this share of a panel under one is darker than
 *  BLACK (0.5% and up in the captures of issue #1). With the black level
 *  raised (a limited RGB range, brightness) there is none. */
const BLACK = 6
const BLACK_SHARE = 0.001
/** The blue of the item background with default display settings. */
const NAVY_BLUE = 28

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

/** The icons as a frame with `gain` shows them. */
export function iconsThroughGain(icons: IconGroup[], gain: number): IconGroup[] {
  const lut = throughGain(gain)
  return icons.map((g) => ({ ...g, sig: coarse(g.fine, lut), gain }))
}

/**
 * Gains `img` may have, likeliest first, by the blue of its item background.
 * A gain spreads the navy's red and green (0 to 3 as drawn) over 0 to 40, so
 * the navy is no longer one flat shade; its blue stays within a few values,
 * well above them. Pixels are counted by their blue, those only that are navy
 * once the gain that blue stands for is undone. None when the frame's black
 * is not black: that is another shift (see calibrate.ts).
 */
export function gainCandidates(img: Rgba, area: Box): number[] {
  const gainOf = (b: number) => linear(b) / linear(NAVY_BLUE)
  const undo: (Uint8Array | null)[] = Array.from({ length: 256 }, (_, b) => {
    const g = gainOf(b)
    return g >= GAIN.min && g <= GAIN.max ? Uint8Array.from({ length: 256 }, (_, v) => Math.round(srgb(linear(v) / g))) : null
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
  if (black < BLACK_SHARE * area.w * area.h) return []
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

/**
 * How much brighter than plain item background the background in `box` is, per
 * channel, in linear light. Slots tint it (the gold-framed ones warmly), too
 * little to matter as drawn, but the gain makes it as strong as the tint that
 * tells two essences apart.
 */
export function slotTint(img: Rgba, box: Box, gain: number): [number, number, number] {
  const lut = throughGain(gain)
  const navy = lut[ITEM_BG[2]]
  const sum = [0, 0, 0]
  let n = 0
  for (let y = box.y; y < box.y + box.h; y++) {
    for (let x = box.x; x < box.x + box.w; x++) {
      const o = (y * img.width + x) * 4
      const b = img.data[o + 2]
      if (b < 0.75 * navy || b > 1.3 * navy || b - Math.max(img.data[o], img.data[o + 1]) < 0.25 * navy) continue
      n++
      for (let ch = 0; ch < 3; ch++) sum[ch] += linear(img.data[o + ch])
    }
  }
  // Too little of it shows between icon and frame to tell.
  if (n < 0.015 * box.w * box.h) return [0, 0, 0]
  return [0, 1, 2].map((ch) => sum[ch] / n - gain * linear(ITEM_BG[ch])) as [number, number, number]
}

/** A signature (in frame values) with `tint` added. */
export function tinted(sig: Uint8Array, tint: [number, number, number]): Uint8Array {
  const luts = tint.map((t) => Uint8Array.from({ length: 256 }, (_, v) => Math.round(srgb(Math.max(0, linear(v) + t)))))
  return sig.map((v, o) => luts[o % 3][v])
}
