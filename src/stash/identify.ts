/** Which exchange item a stash cell holds, by comparing its picture with the
 *  bundled icon signatures (src/data/icons.json). */

import { type IconFile, isUnique } from '../core/icons'
import type { Box, Rgba } from '../core/image'
import { BESIDE_MARK, belowNumber, between, coarse, differences, distance, fromBase64, SIG, signature } from '../core/signature'
import { slotTint, tinter } from './hdr'
import { inTiers, tierMarks } from './tier'

export interface IconGroup {
  /** Every item drawn with this icon (usually one; Greater and Perfect
   *  currencies share their base orb's icon, uncut gems share one per kind). */
  names: string[]
  /** Size in cells. */
  w: number
  h: number
  sig: Uint8Array
  /** The icon at FINE x FINE, which `sig` is averaged from. */
  fine: Uint8Array
  /** Clipped as a frame that clips its top values shows it (see
   *  calibrate.ts iconsAsSeen): matched with CLIPPED. */
  clipped?: boolean
  /** Set when `sig` is the icon as an HDR frame of this gain shows it (see
   *  hdr.ts iconsThroughGain): matched with HDR, against the frame as captured. */
  gain?: number
}

/** The exchange items: uniques are not told apart in a stash. */
export function loadIcons(file: IconFile): IconGroup[] {
  return file.groups.filter((g) => !isUnique(g)).map((g) => {
    const fine = fromBase64(g.sig)
    return { names: g.items.map((i) => i.name), w: g.w, h: g.h, sig: coarse(fine), fine }
  })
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
/** A match no other icon comes near: the dark box behind a stack size of three
 *  or four digits covers a good part of the icon, which put a Vaal Orb at 34
 *  in a window 1047 px tall, its runner-up at 59 (in a screenshot of 256
 *  colours with the navy restored, so about that far). With the right icon left
 *  out, the nearest of 427 cells' other icons were at most 1.41 times clearer
 *  than the next. */
export const ALONE = { distance: 38, ratio: 1.6, apart: 2 }
/** A match in a frame that clips its top values (HDR through an 8-bit
 *  capture): what was brighter than the clip is lost, and cells sit about
 *  twice as far from their icons as usual, the right icon still clearly
 *  nearest. No farther than this, with both the runner-up and the nearest
 *  lookalike clearly farther. An item no icon is for has a runner-up about
 *  as near as its nearest. */
export const CLIPPED = { distance: 40, ratio: 1.5, apart: 1.5 }
/** A match in an HDR frame, against the icons as it shows them. Rivals are
 *  weighed by where the cell lies between the two icons (signature.ts
 *  between): runes of one tier differ in a thin glyph under a glow common to
 *  all. `near` is close enough for a lookalike match; farther, up to `far`,
 *  the runner-up has to be clearly farther too. Measured on the 96 items in
 *  the captures of issue #1: the right icon lies at 12 to 37, above 30 only
 *  for Perfect essences, which stand apart from the rest. With the right icon
 *  left out, items of another kind lie at 40 and up. */
export const HDR = { near: 30, rival: 0.4, far: 42, farRatio: 1.15, farRival: 0.3 }
/** Where a cell matches no icon, the number on it may cover more of it than the
 *  corner that is skipped: then the icon is looked for below it, down from these
 *  shares of its height. Above, this share of the pixels must look as under a
 *  number: no brighter than the icon, or grey as the digits; and of those the
 *  icon is bright in, this share less than half as bright: under the box. */
const COVERED = { from: [0.5, 0.62].map(belowNumber), share: 0.9, bright: 90, box: 0.35 }
/** Icons refined with small shifts after the first pass. */
const SHORTLIST = 6
const SHORTLIST_HDR = 10
/** Icons an HDR frame's slot tint (hdr.ts slotTint) is added to. */
const PRESELECT_HDR = 60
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
  /** The icons nearest to it, nearest first. */
  ranked: { g: IconGroup; d: number }[]
}

/** `apart`: how many times closer the cell is to the best icon than to its
 *  nearest lookalike, on the pixels where the two differ. */
export function accepted(best: number, second: number, apart = 0, clipped = false): boolean {
  const ratio = best > 0 ? second / best : Infinity
  if (clipped && best <= CLIPPED.distance && ratio >= CLIPPED.ratio && apart >= CLIPPED.apart) return true
  return (
    (best <= CLOSE.distance && ratio >= CLOSE.ratio) ||
    (best <= CLEAR.distance && (ratio >= CLEAR.ratio || apart >= LOOKALIKE.ratio)) ||
    (best <= FAR.distance && ratio >= FAR.ratio && apart >= FAR.apart) ||
    (best <= ALONE.distance && ratio >= ALONE.ratio && apart >= ALONE.apart)
  )
}

/** The match in an HDR frame (see HDR), or null. Where clipping left a
 *  lookalike about as near as the best icon, it can be either: a group that
 *  names both. */
export function acceptedHdr(icon: IconGroup, best: number, second: number, rivals: { g: IconGroup; t: number }[]): IconGroup | null {
  const closest = Math.max(0, ...rivals.map((r) => r.t))
  if (best <= HDR.near) {
    const unsure = rivals.filter((r) => r.t > HDR.rival)
    return unsure.length ? { ...icon, names: [icon, ...unsure.map((r) => r.g)].flatMap((g) => g.names) } : icon
  }
  return best <= HDR.far && second >= HDR.farRatio * best && closest <= HDR.farRival ? icon : null
}

/** What was identified in a picture, by the icons compared with: finding the
 *  window, undoing its colours and pricing it ask for the same boxes. */
const done = new WeakMap<Rgba, WeakMap<IconGroup[], Map<string, Identified>>>()

/** As `match`, once per box. */
export function identify(img: Rgba, box: Box, cell: number, icons: IconGroup[]): Identified {
  let byIcons = done.get(img)
  if (!byIcons) done.set(img, (byIcons = new WeakMap()))
  let boxes = byIcons.get(icons)
  if (!boxes) byIcons.set(icons, (boxes = new Map()))
  const key = `${box.x},${box.y},${box.w},${box.h},${cell}`
  let found = boxes.get(key)
  if (!found) boxes.set(key, (found = match(img, box, cell, icons)))
  return found
}

/** The icon of the item in `box`. `cell` is the side of a plain stash cell:
 *  an icon is drawn that size, centred in its slot (gold-framed special-tab
 *  slots are larger than the icon). Items larger than one cell are compared
 *  with icons of the same size only. */
function match(img: Rgba, box: Box, cell: number, icons: IconGroup[]): Identified {
  const w = Math.max(1, Math.round(box.w / cell))
  const h = Math.max(1, Math.round(box.h / cell))
  // The icon's area: the box itself for large items, else a centred cell.
  const iw = w > 1 ? box.w : cell
  const ih = h > 1 ? box.h : cell
  const ix = Math.round(box.x + (box.w - iw) / 2)
  const iy = Math.round(box.y + (box.h - ih) / 2)
  const candidates = icons.filter((g) => g.w === w && g.h === h)
  if (!candidates.length) return { group: null, best: Infinity, second: Infinity, apart: 0, nearest: icons[0], at: { x: ix, y: iy, w: iw, h: ih }, ranked: [] }

  const base = signature(img, ix, iy, iw, ih)
  const gain = candidates[0].gain
  const nearest = (from: IconGroup[], n: number, mask?: readonly boolean[]) =>
    from
      .map((g) => ({ g, d: distance(base, g.sig, mask) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, n)
  let shortlist = nearest(candidates, gain ? PRESELECT_HDR : SHORTLIST)
  if (gain) {
    const tinted = tinter(slotTint(img, box, gain))
    shortlist = nearest(
      shortlist.map(({ g }) => ({ ...g, sig: tinted(g.sig) })),
      SHORTLIST_HDR,
    )
  }
  // Box edges can be a pixel or two off: try small shifts for the shortlist.
  // A box wider than its icon (a gold-framed slot, or navy from beside the
  // slot taken in) may hold the icon anywhere in it: try every place.
  const rx = SHIFT + Math.max(0, Math.ceil((box.w - iw) / 2))
  const ry = SHIFT + Math.max(0, Math.ceil((box.h - ih) / 2))
  const sigs: { sig: Uint8Array; dx: number; dy: number }[] = []
  for (let dy = -ry; dy <= ry; dy++) {
    for (let dx = -rx; dx <= rx; dx++) sigs.push({ sig: dx || dy ? signature(img, ix + dx, iy + dy, iw, ih) : base, dx, dy })
  }
  const score = (mask?: readonly boolean[], from = shortlist) =>
    from
      .map(({ g }) => {
        let d = Infinity
        let at = sigs[0]
        for (const s of sigs) {
          const ds = distance(s.sig, g.sig, mask)
          if (ds < d) {
            d = ds
            at = s
          }
        }
        return { g, d, at }
      })
      .sort((a, b) => a.d - b.d)
  let scored = score()
  let beside: readonly boolean[] | undefined
  // The HDR limits (see HDR) were measured with the mark's box compared.
  if (!gain && inTiers(scored[0].g.names) && tierMarks(img, { x: ix + scored[0].at.dx, y: iy + scored[0].at.dy, w: iw, h: ih })) {
    beside = BESIDE_MARK
    scored = score(beside)
  }
  const best = scored[0]
  const second = scored[1]?.d ?? Infinity
  const apart = apartness(scored, beside)
  const at = { x: ix + best.at.dx, y: iy + best.at.dy, w: iw, h: ih }
  if (gain) {
    const rivals = scored.slice(1).map(({ g }) => ({ g, t: between(best.at.sig, best.g.sig, g.sig) }))
    return { group: acceptedHdr(best.g, best.d, second, rivals), best: best.d, second, apart, nearest: best.g, at, ranked: scored }
  }
  const found = { group: accepted(best.d, second, apart, best.g.clipped) ? best.g : null, best: best.d, second, apart, nearest: best.g, at, ranked: scored }
  if (found.group || w > 1 || h > 1) return found
  for (const mask of COVERED.from) {
    const below = score(mask, nearest(candidates, SHORTLIST, mask))
    const [top, next] = below
    const clear = apartness(below, mask)
    if (!accepted(top.d, next?.d ?? Infinity, clear, top.g.clipped) || !covered(top.at.sig, top.g.sig, mask)) continue
    return { group: top.g, best: top.d, second: next?.d ?? Infinity, apart: clear, nearest: top.g, at: { x: ix + top.at.dx, y: iy + top.at.dy, w: iw, h: ih }, ranked: below }
  }
  return found
}

interface Scored {
  g: IconGroup
  d: number
  at: { sig: Uint8Array }
}

/** How much nearer the first of `scored` is than each close runner-up, on the
 *  pixels of `mask` the two icons differ in. */
function apartness([best, ...others]: Scored[], mask?: readonly boolean[]): number {
  let apart = Infinity
  for (const other of others) {
    if (other.d >= best.d * CLEAR.ratio) continue
    const where = differences(best.g.sig, other.g.sig, LOOKALIKE.share, mask)
    const near = distance(best.at.sig, best.g.sig, where)
    apart = Math.min(apart, near > 0 ? distance(best.at.sig, other.g.sig, where) / near : Infinity)
  }
  return apart
}

/** Whether the part of `icon` above the pixels of `mask` is under a number in
 *  `sig` (see COVERED). */
function covered(sig: Uint8Array, icon: Uint8Array, mask: readonly boolean[]): boolean {
  let n = 0
  let all = 0
  let bright = 0
  let dark = 0
  for (let k = 0; k < mask.length && !mask[k]; k++) {
    const light = (s: Uint8Array) => s[k * 3] + s[k * 3 + 1] + s[k * 3 + 2]
    const spread = Math.max(sig[k * 3], sig[k * 3 + 1], sig[k * 3 + 2]) - Math.min(sig[k * 3], sig[k * 3 + 1], sig[k * 3 + 2])
    all++
    if (light(icon) >= COVERED.bright) {
      bright++
      if (light(sig) < light(icon) / 2) dark++
    }
    if (light(sig) <= light(icon) + 30 || (spread < 24 && k % SIG < SIG * 0.95)) n++
  }
  return n >= COVERED.share * all && dark > 0 && dark >= COVERED.box * bright
}
