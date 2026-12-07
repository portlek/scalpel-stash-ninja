/** Which exchange item a stash cell holds, by comparing its picture with the
 *  bundled icon signatures (src/data/icons.json). */

import type { Box } from './detect'
import { distance, fromBase64, type Rgba, signature } from './signature'

export interface IconGroup {
  /** Every item drawn with this icon (usually one; Greater and Perfect
   *  currencies share their base orb's icon, uncut gems share one per kind). */
  names: string[]
  /** Size in cells. */
  w: number
  h: number
  sig: Uint8Array
}

export interface IconFile {
  leagues: string[]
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
/** Icons refined with small shifts after the first pass. */
const SHORTLIST = 6
/** Shifts tried, in frame px, to line the cell up with the icon. */
const SHIFT = 2

export interface Identified {
  /** The matched icon, or null when no icon is close and clear enough. */
  group: IconGroup | null
  /** Distance to the best icon, and to the runner-up. */
  best: number
  second: number
  /** Best icon even when rejected (for the debug log). */
  nearest: IconGroup
}

export function accepted(best: number, second: number): boolean {
  const ratio = best > 0 ? second / best : Infinity
  return (best <= CLOSE.distance && ratio >= CLOSE.ratio) || (best <= CLEAR.distance && ratio >= CLEAR.ratio)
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
  if (!candidates.length) return { group: null, best: Infinity, second: Infinity, nearest: icons[0] }

  const base = signature(img, ix, iy, iw, ih)
  const shortlist = candidates
    .map((g) => ({ g, d: distance(base, g.sig) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, SHORTLIST)
  // Box edges can be a pixel or two off: try small shifts for the shortlist.
  const sigs: Uint8Array[] = []
  for (let dy = -SHIFT; dy <= SHIFT; dy++) {
    for (let dx = -SHIFT; dx <= SHIFT; dx++) sigs.push(dx || dy ? signature(img, ix + dx, iy + dy, iw, ih) : base)
  }
  const scored = shortlist
    .map(({ g }) => ({ g, d: Math.min(...sigs.map((s) => distance(s, g.sig))) }))
    .sort((a, b) => a.d - b.d)
  const best = scored[0]
  const second = scored[1]?.d ?? Infinity
  return { group: accepted(best.d, second) ? best.g : null, best: best.d, second, nearest: best.g }
}
