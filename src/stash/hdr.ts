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

import type { Box, Rgba } from '../core/image'
import { coarse, ITEM_BG } from '../core/signature'
import { linear, srgb, throughGain } from '../core/tone'
import type { IconGroup } from './identify'

let made: { from: IconGroup[]; gain: number; icons: IconGroup[] } | null = null

/** The icons as a frame with `gain` shows them; the last ones are kept, for a
 *  display has one gain. */
export function iconsThroughGain(icons: IconGroup[], gain: number): IconGroup[] {
  if (made?.from !== icons || made.gain !== gain) {
    const lut = throughGain(gain)
    made = { from: icons, gain, icons: icons.map((g) => ({ ...g, sig: coarse(g.fine, lut), gain })) }
  }
  return made.icons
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

/** Adds `tint` to signatures (in frame values). */
export function tinter(tint: [number, number, number]): (sig: Uint8Array) => Uint8Array {
  const luts = tint.map((t) => Uint8Array.from({ length: 256 }, (_, v) => Math.round(srgb(Math.max(0, linear(v) + t)))))
  return (sig) => sig.map((v, o) => luts[o % 3][v])
}
