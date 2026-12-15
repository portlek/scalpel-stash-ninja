/** Which exchange item a stash cell holds, by comparing its picture with the
 *  bundled icon signatures (src/data/icons.json). */

import type { Box } from './detect'
import { differences, distance, fromBase64, type Rgba, signature } from './signature'

export interface IconGroup {
  /** Every item drawn with this icon (usually one; Greater and Perfect
   *  currencies share their base orb's icon, uncut gems share one per kind). */
  names: string[]
  /** Size in cells. */
  w: number
  h: number
  sig: Uint8Array
  /** Clipped as a frame that clips its top values shows it (see
   *  calibrate.ts iconsAsSeen): matched with CLIPPED. */
  clipped?: boolean
}

export interface IconFile {
  leagues: string[]
  /** ISO time of the build. */
  builtAt: string
  size: number
  groups: { names: string[]; w: number; h: number; sig: string }[]
}

export function loadIcons(file: IconFile): IconGroup[] {
  return file.groups.map((g) => ({ names: g.names, w: g.w, h: g.h, sig: fromBase64(g.sig) }))
}

/** A close match: at most this distance, beating the runner-up by this ratio. */
export const CLOSE = { distance: 16, ratio: 1.4 }
/** A looser match that stands far apart from every other icon. */
export const CLEAR = { distance: 22, ratio: 2.2 }
/** A lookalike match: no farther than CLEAR, and on the pixels where the best
 *  icon differs from each close runner-up (its glyph, its tint), the cell is
 *  this many times closer to the best one. Runner-ups count while within
 *  CLEAR.ratio of the best; `share` is the part of the icon compared. */
export const LOOKALIKE = { ratio: 1.15, share: 0.25 }
/** A far match (glowing icons, Perfect essences): no farther than this, and
 *  both the runner-up and, on the pixels they differ in, the nearest
 *  lookalike clearly farther. */
export const FAR = { distance: 30, ratio: 1.3, apart: 2 }
/** A match in a frame that clips its top values (HDR through an 8-bit
 *  capture): what was brighter than the clip is lost, and cells sit about
 *  twice as far from their icons as usual, the right icon still clearly
 *  nearest. No farther than this, with both the runner-up and the nearest
 *  lookalike clearly farther. An item no icon is for has a runner-up about
 *  as near as its nearest. */
export const CLIPPED = { distance: 40, ratio: 1.5, apart: 1.5 }
/** Icons refined with small shifts after the first pass. */
const SHORTLIST = 6
/** Shifts tried, in frame px, to line the cell up with the icon. */
const SHIFT = 4

export interface Identified {
  /** The matched icon, or null when no icon is close and clear enough. */
  group: IconGroup | null
  /** Distance to the best icon, and to the runner-up. */
  best: number
  second: number
  /** How far apart from its nearest lookalike (see LOOKALIKE). */
  apart: number
  /** Best icon even when rejected (for the debug log). */
  nearest: IconGroup
  /** Where the icon was found: its area in frame px. */
  at: Box
}

/** `apart`: how many times closer the cell is to the best icon than to its
 *  nearest lookalike, on the pixels where the two differ. */
export function accepted(best: number, second: number, apart = 0, clipped = false): boolean {
  const ratio = best > 0 ? second / best : Infinity
  if (clipped && best <= CLIPPED.distance && ratio >= CLIPPED.ratio && apart >= CLIPPED.apart) return true
  return (
    (best <= CLOSE.distance && ratio >= CLOSE.ratio) ||
    (best <= CLEAR.distance && (ratio >= CLEAR.ratio || apart >= LOOKALIKE.ratio)) ||
    (best <= FAR.distance && ratio >= FAR.ratio && apart >= FAR.apart)
  )
}

/** The icon of the item in `box`. `cell` is the side of a plain stash cell:
 *  an icon is drawn that size, centred in its slot (gold-framed special-tab
 *  slots are larger than the icon). Items larger than one cell are compared
 *  with icons of the same size only. */
export function identify(img: Rgba, box: Box, cell: number, icons: IconGroup[]): Identified {
  const w = Math.max(1, Math.round(box.w / cell))
  const h = Math.max(1, Math.round(box.h / cell))
  // The icon's area: the box itself for large items, else a centred cell.
  const iw = w > 1 ? box.w : cell
  const ih = h > 1 ? box.h : cell
  const ix = Math.round(box.x + (box.w - iw) / 2)
  const iy = Math.round(box.y + (box.h - ih) / 2)
  const candidates = icons.filter((g) => g.w === w && g.h === h)
  if (!candidates.length) return { group: null, best: Infinity, second: Infinity, apart: 0, nearest: icons[0], at: { x: ix, y: iy, w: iw, h: ih } }

  const base = signature(img, ix, iy, iw, ih)
  const shortlist = candidates
    .map((g) => ({ g, d: distance(base, g.sig) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, SHORTLIST)
  // Box edges can be a pixel or two off: try small shifts for the shortlist.
  // A box wider than its icon (a gold-framed slot, or navy from beside the
  // slot taken in) may hold the icon anywhere in it: try every place.
  const rx = SHIFT + Math.max(0, Math.ceil((box.w - iw) / 2))
  const ry = SHIFT + Math.max(0, Math.ceil((box.h - ih) / 2))
  const sigs: { sig: Uint8Array; dx: number; dy: number }[] = []
  for (let dy = -ry; dy <= ry; dy++) {
    for (let dx = -rx; dx <= rx; dx++) sigs.push({ sig: dx || dy ? signature(img, ix + dx, iy + dy, iw, ih) : base, dx, dy })
  }
  const scored = shortlist
    .map(({ g }) => {
      let d = Infinity
      let at = sigs[0]
      for (const s of sigs) {
        const ds = distance(s.sig, g.sig)
        if (ds < d) {
          d = ds
          at = s
        }
      }
      return { g, d, at }
    })
    .sort((a, b) => a.d - b.d)
  const best = scored[0]
  const second = scored[1]?.d ?? Infinity
  // Against each close runner-up, on the pixels the two icons differ in.
  let apart = Infinity
  for (const other of scored.slice(1)) {
    if (other.d >= best.d * CLEAR.ratio) continue
    const mask = differences(best.g.sig, other.g.sig, LOOKALIKE.share)
    const near = distance(best.at.sig, best.g.sig, mask)
    apart = Math.min(apart, near > 0 ? distance(best.at.sig, other.g.sig, mask) / near : Infinity)
  }
  const at = { x: ix + best.at.dx, y: iy + best.at.dy, w: iw, h: ih }
  return { group: accepted(best.d, second, apart, best.g.clipped) ? best.g : null, best: best.d, second, apart, nearest: best.g, at }
}
