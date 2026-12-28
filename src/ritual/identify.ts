/** Which item a reward is, by comparing its picture with the bundled icon
 *  signatures (src/data/icons.json). */

import { type IconFile, isUnique, type ItemRef } from '../core/icons'
import type { Box } from '../core/image'
import { coarse, distance, fromBase64, SIG, type SummedImage } from '../core/signature'

export interface IconGroup {
  /** Every item drawn with this icon, usually one; uniques on their plain bases. */
  items: ItemRef[]
  /** Size in cells. */
  w: number
  h: number
  unique: boolean
  sig: Uint8Array
  /** The icon at FINE x FINE, which `sig` is averaged from. */
  fine: Uint8Array
}

/** A base a player makes from the plain one with a rune: Ritual offers the
 *  plain one, and that is what the reward is worth. */
const isUpgraded = (i: ItemRef) => /^(Runemastered|Runeforged) /.test(i.base ?? '')

export function loadIcons(file: IconFile): IconGroup[] {
  // By unique, its plain bases.
  const plain = new Map<string, ItemRef[]>()
  for (const i of file.groups.flatMap((g) => g.items)) {
    if (i.base !== undefined && !isUpgraded(i)) plain.set(i.name, [...(plain.get(i.name) ?? []), i])
  }
  return file.groups.map((g) => {
    // poe.ninja's picture of a plain base can be the foil version, and the one
    // the game draws that of an upgraded base: it stands for the plain ones.
    const own = g.items.filter((i) => !isUpgraded(i))
    const items = own.length ? own : [...new Set(g.items.map((i) => i.name))].flatMap((n) => plain.get(n) ?? g.items.filter((i) => i.name === n))
    const fine = fromBase64(g.sig)
    return { items, w: g.w, h: g.h, unique: isUnique(g), sig: coarse(fine), fine }
  })
}

/** The signature pixels to compare, for an item of `w` x `h` cells. Left out:
 *  its edges (cell lines, the gold frame some rewards have), and the corners
 *  the game draws over: the stack size (or a unique's ornament) at the top
 *  left, the emblem of a deferred reward (or the other ornament) at the bottom
 *  right. `plain` is a unique without that frame and emblem. */
const masks = new Map<string, boolean[]>()
function maskFor(w: number, h: number, plain: boolean): boolean[] {
  const id = `${w}x${h}${plain}`
  let mask = masks.get(id)
  if (!mask) {
    // All in cells.
    const edge = plain ? 0.07 : 0.13
    const start = 0.38
    const end = plain ? 0.32 : 0.48
    mask = Array.from({ length: SIG * SIG }, (_, k) => {
      const x = (((k % SIG) + 0.5) / SIG) * w
      const y = ((Math.floor(k / SIG) + 0.5) / SIG) * h
      if (x < edge || y < edge || x > w - edge || y > h - edge) return false
      return !(x < start && y < start) && !(x > w - end && y > h - end)
    })
    masks.set(id, mask)
  }
  return mask
}

/** How alike the shapes of two pictures are, whatever their colours and
 *  brightness: the correlation of their greys over the pixels `mask` holds
 *  (1 = the same). */
export function likeness(a: Uint8Array, b: Uint8Array, mask: boolean[]): number {
  const grey = (s: Uint8Array, k: number) => 0.3 * s[k * 3] + 0.59 * s[k * 3 + 1] + 0.11 * s[k * 3 + 2]
  let n = 0
  let ma = 0
  let mb = 0
  for (let k = 0; k < mask.length; k++) {
    if (!mask[k]) continue
    n++
    ma += grey(a, k)
    mb += grey(b, k)
  }
  ma /= n
  mb /= n
  let ab = 0
  let aa = 0
  let bb = 0
  for (let k = 0; k < mask.length; k++) {
    if (!mask[k]) continue
    const da = grey(a, k) - ma
    const db = grey(b, k) - mb
    ab += da * db
    aa += da * da
    bb += db * db
  }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0
}

/** Shifts tried, in px at 1440p, to line the reward up with an icon. */
const SHIFT = 3
/** Icons refined with shifts after the first pass. */
const SHORTLIST = 8

/** A match is trusted at most this far off, and this much nearer than the
 *  runner-up. On the screenshots in testdata/, right icons lie at 6 to 25 and
 *  the runner-ups at 28 and up. */
const CLOSE = { distance: 28, ratio: 1.5 }
/** A greyed-out reward is matched by its shape alone: this alike, or a little
 *  less where every other icon is `apart` less alike. Every icon as alike as
 *  the best one, give or take `tie`, is one it can be (omens that differ in
 *  colour only). In testdata/, right icons are 0.93 to 0.995 alike. */
const GREY = { likeness: 0.95, tie: 0.015, less: 0.9, apart: 0.2 }
/** An icon farther off than this before any shift does not get near by shifting. */
const HOPELESS = { grey: 0.4, colour: 50 }

export interface Match {
  icon: IconGroup
  /** Difference from the icon; for a grey one, 1 - likeness. */
  distance: number
}

/** What a reward can be the size of. */
export interface Size {
  w: number
  h: number
  unique: boolean
}

/** A place in the grid an item may take up. */
export interface Place extends Size {
  box: Box
  deferred: boolean
}

type Measure = (sig: Uint8Array, icon: IconGroup) => number

/** The place the item takes up, of those that begin in its first cell, with the
 *  icons nearest to it, best first. `height` is that of the frame. */
export function identify(img: SummedImage, height: number, places: Place[], grey: boolean, icons: IconGroup[]): { place: Place; matches: Match[] } | null {
  const rough = places.flatMap((place) => {
    const { w, h, unique, box } = place
    const mask = maskFor(w, h, unique && !place.deferred)
    const measure: Measure = (sig, icon) => (grey ? 1 - likeness(sig, icon.sig, mask) : distance(sig, icon.sig, mask))
    const sig = img.signature(box.x, box.y, box.w, box.h)
    const matches = icons
      .filter((g) => g.w === w && g.h === h && g.unique === unique)
      .map((icon) => ({ icon, distance: measure(sig, icon) }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, SHORTLIST)
    return matches.length ? [{ place, matches, measure }] : []
  })
  rough.sort((a, b) => a.matches[0].distance - b.matches[0].distance)
  let best: { place: Place; matches: Match[] } | null = null
  for (const { place, matches, measure } of rough) {
    const near = matches[0].distance
    if (best && (near > (grey ? HOPELESS.grey : HOPELESS.colour) || (accept(best.matches, grey).length && near > CLOSE.ratio * best.matches[0].distance))) break
    const lined = near > (grey ? HOPELESS.grey : HOPELESS.colour) ? matches : lineUp(img, height, place.box, matches, measure)
    if (!best || lined[0].distance < best.matches[0].distance) best = { place, matches: lined }
  }
  return best
}

/** The matches at the shift where each fits best. */
function lineUp(img: SummedImage, height: number, box: Box, matches: Match[], measure: Measure): Match[] {
  const shift = Math.max(1, Math.round((SHIFT * height) / 1440))
  const sigs: Uint8Array[] = []
  for (let dy = -shift; dy <= shift; dy++) for (let dx = -shift; dx <= shift; dx++) sigs.push(img.signature(box.x + dx, box.y + dy, box.w, box.h))
  return matches.map(({ icon }) => ({ icon, distance: Math.min(...sigs.map((s) => measure(s, icon))) })).sort((a, b) => a.distance - b.distance)
}

/** The items the reward can be, from its matches; none when unsure. */
export function accept(matches: Match[], grey: boolean): ItemRef[] {
  const best = matches[0]
  if (!best) return []
  const second = matches.find((m) => m.icon.items[0].name !== best.icon.items[0].name)?.distance ?? Infinity
  if (grey) {
    const alone = best.distance <= 1 - GREY.less && second - best.distance >= GREY.apart
    if (best.distance > 1 - GREY.likeness && !alone) return []
    return matches.filter((m) => m.distance <= best.distance + GREY.tie).flatMap((m) => m.icon.items)
  }
  return best.distance <= CLOSE.distance && second >= CLOSE.ratio * best.distance ? best.icon.items : []
}
