/**
 * The special stash tabs (currency, essences, runes, ...) as the game lays them
 * out. Each of their slots has a fixed place, the same on every display but for
 * the scale, which follows the window's height; and most hold one item only. So
 * a tab that is known needs no guessing where its cells are, and a slot says
 * which item to expect.
 *
 * A league can move slots: what a slot holds is a hint, which the picture in it
 * has to agree with (see bySlot).
 */

import type { Box, Rgba } from '../core/image'
import type { Ui } from '../core/spot'
import { isItemBg, type Navy } from '../core/tone'
import type { IconGroup, Identified } from './identify'

/** Top-left corner at 1440p, in a tab inside a folder, and the item it is for
 *  (null where any item can lie). */
export type Slot = [x: number, y: number, holds: string | null]

export interface Layout {
  name: string
  /** Side of an icon at 1440p. */
  size: number
  slots: Slot[]
}

/** An item's box, and what its slot is for, in a tab whose layout is known. */
export interface Cell extends Box {
  holds?: string
}

/** A tab outside of any folder has no second row of tab names above it. */
const FOLDER_ROW = 47
/** With a controller the same slots lie beside the window's middle: x from
 *  there. In issue #5's capture of the currency tab all 23 items are within a
 *  px of it. */
const CONTROLLER = { x: -981.7, y: 8.5 }

/** Pieces of item background smaller than this (share of a cell) say nothing. */
const PIECE = 0.01
/** A layout is the tab's when its slots hold this share of the item background,
 *  in so many slots. */
const FITS = { share: 0.6, slots: 3 }
/** How far off its slot an icon can be (px at 1440p). */
const OFF = 5
/** A filled slot has this share of it in item background, which comes this
 *  close to two of its sides at least: one corner can be all an icon leaves. In
 *  a dark frame the picture of an empty slot can pass for item background: it
 *  ends 0.13 of the slot short of them. */
const FILLED = { navy: 0.03, edge: 0.08, sides: 2 }

/** Whether the slot at `b` holds an item. */
function filled(img: Rgba, b: Box, navy: Navy): boolean {
  let n = 0
  let x0 = b.w
  let y0 = b.h
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < b.h; y++) {
    for (let x = 0; x < b.w; x++) {
      const o = ((b.y + y) * img.width + b.x + x) * 4
      if (!isItemBg(img.data[o], img.data[o + 1], img.data[o + 2], navy)) continue
      n++
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
  }
  const edge = Math.max(2, FILLED.edge * b.w)
  const sides = [x0, y0, b.w - 1 - x1, b.h - 1 - y1].filter((gap) => gap <= edge).length
  return n >= FILLED.navy * b.w * b.h && sides >= FILLED.sides
}

const inside = (p: Box, b: Box, by: number) => p.x >= b.x - by && p.y >= b.y - by && p.x + p.w <= b.x + b.w + by && p.y + p.h <= b.y + b.h + by

/** The tab that `pieces` of item background lie in the slots of: its filled
 *  slots, and the pieces outside of all its slots. Null when none is it. */
export function fitLayout<P extends Box & { n: number }>(
  img: Rgba,
  pieces: P[],
  navy: Navy,
  layouts: Layout[],
  ui: Ui = 'mouse',
): { cells: Cell[]; size: number; rest: P[] } | null {
  const k = img.height / 1440
  let best: { share: number; layout: Layout; at: Box[] } | null = null
  for (const layout of layouts) {
    const size = Math.round(layout.size * k)
    const told = pieces.filter((p) => p.n >= PIECE * size * size)
    const all = told.reduce((sum, p) => sum + p.n, 0)
    if (!all) continue
    for (const up of [0, FOLDER_ROW]) {
      const at = layout.slots.map(([x, y]) => {
        const [sx, sy] = ui === 'mouse' ? [x * k, (y - up) * k] : [img.width / 2 + (x + CONTROLLER.x) * k, (y - up + CONTROLLER.y) * k]
        return { x: Math.round(sx), y: Math.round(sy), w: size, h: size }
      })
      let held = 0
      const used = new Set<number>()
      for (const p of told) {
        const slot = at.findIndex((b) => inside(p, b, OFF * k))
        if (slot < 0) continue
        held += p.n
        used.add(slot)
      }
      const share = held / all
      if (used.size >= FITS.slots && share >= FITS.share && (!best || share > best.share)) best = { share, layout, at }
    }
  }
  if (!best) return null
  const { layout, at } = best
  const size = at[0].w
  const rest = pieces.filter((p) => !at.some((b) => inside(p, b, OFF * k)))
  // A league has moved this slot when background lies across its edge.
  const moved = (b: Box) => rest.some((p) => p.n >= PIECE * size * size && p.x < b.x + b.w - OFF * k && p.x + p.w > b.x + OFF * k && p.y < b.y + b.h - OFF * k && p.y + p.h > b.y + OFF * k)
  const cells = at.flatMap((box, i): Cell[] => {
    if (moved(box)) return []
    if (box.x < 0 || box.y < 0 || box.x + box.w > img.width || box.y + box.h > img.height || !filled(img, box, navy)) return []
    const holds = layout.slots[i][2]
    return [holds ? { ...box, holds } : box]
  })
  return { cells, size, rest }
}

/** The item a slot is for counts as seen when its icon is the nearest and no
 *  farther than `nearest`, or hardly farther than the nearest (`ratio`) and no
 *  farther than `close`: runes of a tier and essences of a kind differ little. */
const SEEN = { nearest: 45, close: 30, ratio: 1.15 }

const isFor = (g: IconGroup, holds: string) => g.names.includes(holds)

/** Whether the items found are mostly the ones their slots are for: if not, it
 *  is another tab, or a league has moved its slots. */
export function confirmed(found: { holds?: string; id: Identified }[]): boolean {
  const told = found.filter((f) => f.holds)
  const agree = told.filter((f) => isFor(f.id.nearest, f.holds!))
  return agree.length * 2 > told.length && agree.some((f) => f.id.group)
}

/** The item in a slot that is for `holds`, or null when the picture in it is
 *  not that item's. */
export function bySlot(id: Identified, holds: string): IconGroup | null {
  const expected = id.ranked.find((r) => isFor(r.g, holds))
  if (!expected) return null
  const nearest = isFor(id.nearest, holds) && id.best <= SEEN.nearest
  const close = expected.d <= SEEN.close && expected.d <= SEEN.ratio * id.best
  return nearest || close ? { ...expected.g, names: [holds] } : null
}
