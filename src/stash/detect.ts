/**
 * Finds the occupied cells of an open stash tab. PoE paints a flat navy
 * background behind every item in a stash, whatever the tab type, and nowhere
 * else in the stash panel: empty cells, the greyed-out placeholders of special
 * tabs and the panel art all differ. So the items are the navy areas.
 *
 * An item's icon covers part of its navy background, often splitting it into
 * pieces. Cells whose navy shows as one square give the cell size and the
 * grid; the pieces of the other cells are snapped onto that grid.
 */

import type { Box, Rgba } from '../core/image'
import type { Ui } from '../core/spot'
import { isItemBg, NAVY, type Navy } from '../core/tone'
import layoutFile from '../data/layouts.json'
import { type Cell, fitLayout, type Layout } from './layouts'

/** The special tabs whose slots are known. */
const LAYOUTS = layoutFile.layouts as Layout[]

/** The stash panel, as fractions of the game height (the UI scales with
 *  height and is anchored to the left edge): x from 0, y from the tab
 *  headers to below the largest tab layout. */
export const PANEL = { x0: 0, x1: 0.64, y0: 0.08, y1: 0.8 }
/** With a controller the list of tabs is left of the items, and the panel is
 *  placed from the middle of the window: x from there. */
const CONTROLLER = { x0: -980 / 1440, x1: -80 / 1440 }

/** Side of a plain stash cell, as a fraction of the game height (69 px at 1440p). */
export const CELL = 69 / 1440

export function panelRect(width: number, height: number, ui: Ui = 'mouse'): Box {
  const [from, { x0, x1 }] = ui === 'mouse' ? [0, PANEL] : [width / 2, CONTROLLER]
  const x = Math.max(0, Math.round(from + x0 * height))
  const y = Math.round(PANEL.y0 * height)
  return {
    x,
    y,
    w: Math.min(width, Math.round(from + x1 * height)) - x,
    h: Math.min(height, Math.round(PANEL.y1 * height)) - y,
  }
}

/** Right edge of the stash panel itself (with a mouse, the read area reaches a little past it). */
export function stashRight(width: number, height: number, ui: Ui = 'mouse'): number {
  const r = panelRect(width, height, ui)
  if (ui === 'controller') return r.x + r.w
  return Math.min(width, Math.round(r.x + r.w - 0.03 * height))
}

/** The default navy's centre: max(r, g) and blue. */
export const NAVY_AT = { rg: 4, b: 28 }

/**
 * Item background ranges to try when the default finds nothing. HDR, a
 * raised brightness or gamma, or a limited RGB range move the dark colours:
 * the navy (3, 4, 28) can show as (22, 23, 45), outside the default range.
 * The navy fills most of every item cell, so it is among the most common
 * dark blue-grey shades in the panel, though rune icons and the greyed-out
 * slots of special tabs can be more common: each of those shades gives a
 * range around it, as wide as the default is around the default navy. The
 * caller tells which one is the navy (see calibrate.ts).
 */
export function navyCandidates(img: Rgba, area: Box): Navy[] {
  // Counts by (max(r, g), b) of dark pixels with blue above a grey red-green,
  // where the picture is flat: the navy is one flat colour, rune icons and
  // greyed-out slots are textured.
  const RG = 112
  const B = 160
  const D = 2
  const hist = new Uint32Array(RG * B)
  const flat = (o: number, p: number) =>
    Math.abs(img.data[o] - img.data[p]) <= 2 && Math.abs(img.data[o + 1] - img.data[p + 1]) <= 2 && Math.abs(img.data[o + 2] - img.data[p + 2]) <= 2
  for (let y = Math.max(D, area.y); y < Math.min(img.height - D, area.y + area.h); y++) {
    for (let x = Math.max(D, area.x); x < Math.min(img.width - D, area.x + area.w); x++) {
      const o = (y * img.width + x) * 4
      const r = img.data[o]
      const g = img.data[o + 1]
      const b = img.data[o + 2]
      const rg = Math.max(r, g)
      if (rg >= RG || b >= B || b - rg < 6 || Math.abs(r - g) > 10) continue
      const row = img.width * 4 * D
      if (flat(o, o - 4 * D) && flat(o, o + 4 * D) && flat(o, o - row) && flat(o, o + row)) hist[rg * B + b]++
    }
  }
  // Counts summed over neighbourhoods (one shade spreads over a few values),
  // and their centres.
  const R = 3
  const peaks: { n: number; rg: number; b: number }[] = []
  for (let rg = 0; rg < RG; rg++) {
    for (let b = 0; b < B; b++) {
      let n = 0
      let srg = 0
      let sb = 0
      for (let i = Math.max(0, rg - R); i <= Math.min(RG - 1, rg + R); i++) {
        for (let j = Math.max(0, b - R); j <= Math.min(B - 1, b + R); j++) {
          const k = hist[i * B + j]
          n += k
          srg += i * k
          sb += j * k
        }
      }
      if (n) peaks.push({ n, rg: srg / n, b: sb / n })
    }
  }
  peaks.sort((p, q) => q.n - p.n)
  // The strongest distinct shades, each with enough pixels for an item's
  // background, other than the default navy (already tried).
  const cell = CELL * img.height
  const shades: { rg: number; b: number }[] = []
  for (const p of peaks) {
    if (shades.length >= 6 || p.n < 0.05 * cell * cell) break
    if (shades.some((q) => Math.abs(q.rg - p.rg) <= 2 * R && Math.abs(q.b - p.b) <= 2 * R)) continue
    shades.push(p)
  }
  return shades
    .filter((p) => Math.abs(p.rg - NAVY_AT.rg) > 4 || Math.abs(p.b - NAVY_AT.b) > 4)
    .map((p) => ({
      rg: Math.round(p.rg + NAVY.rg - NAVY_AT.rg),
      b0: Math.round(p.b + NAVY.b0 - NAVY_AT.b),
      b1: Math.round(p.b + NAVY.b1 - NAVY_AT.b),
      gap: Math.max(4, Math.round(p.b - p.rg - (NAVY_AT.b - NAVY_AT.rg - NAVY.gap))),
    }))
}

/** The mean max(r, g) and blue of the item background pixels (on `navy`)
 *  in `boxes`, or null when there are none. */
export function navyCentre(img: Rgba, boxes: Box[], navy: Navy = NAVY): { rg: number; b: number } | null {
  let n = 0
  let rg = 0
  let blue = 0
  for (const box of boxes) {
    for (let y = box.y; y < box.y + box.h; y++) {
      for (let x = box.x; x < box.x + box.w; x++) {
        const o = (y * img.width + x) * 4
        const r = img.data[o]
        const g = img.data[o + 1]
        const b = img.data[o + 2]
        if (!isItemBg(r, g, b, navy)) continue
        n++
        rg += Math.max(r, g)
        blue += b
      }
    }
  }
  return n ? { rg: rg / n, b: blue / n } : null
}

interface Blob extends Box {
  /** Navy pixels in the blob. */
  n: number
}

/** 4-connected navy areas inside `area`. */
export function blobs(img: Rgba, area: Box, navy: Navy = NAVY): Blob[] {
  const { x: ax, y: ay, w: W, h: H } = area
  const mask = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const o = ((ay + y) * img.width + ax + x) * 4
      if (isItemBg(img.data[o], img.data[o + 1], img.data[o + 2], navy)) mask[y * W + x] = 1
    }
  }
  const out: Blob[] = []
  const stack: number[] = []
  for (let start = 0; start < W * H; start++) {
    if (mask[start] !== 1) continue
    mask[start] = 2
    stack.push(start)
    let x0 = W
    let y0 = H
    let x1 = -1
    let y1 = -1
    let n = 0
    while (stack.length) {
      const p = stack.pop()!
      const x = p % W
      const y = (p - x) / W
      n++
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
      if (x > 0 && mask[p - 1] === 1) (mask[p - 1] = 2), stack.push(p - 1)
      if (x < W - 1 && mask[p + 1] === 1) (mask[p + 1] = 2), stack.push(p + 1)
      if (y > 0 && mask[p - W] === 1) (mask[p - W] = 2), stack.push(p - W)
      if (y < H - 1 && mask[p + W] === 1) (mask[p + W] = 2), stack.push(p + W)
    }
    out.push({ x: ax + x0, y: ay + y0, w: x1 - x0 + 1, h: y1 - y0 + 1, n })
  }
  return out
}

/** Whether navy shows in at least three corners of `b`. A cell's navy frames
 *  its icon, so it reaches the corners; a navy area inside an icon (the dark
 *  disc inside a rune's ring) is round and leaves them empty. */
function framesIcon(img: Rgba, b: Box, n: Navy): boolean {
  const k = Math.max(2, Math.round(b.w * 0.08))
  let corners = 0
  for (const [cx, cy] of [
    [b.x, b.y],
    [b.x + b.w - k, b.y],
    [b.x, b.y + b.h - k],
    [b.x + b.w - k, b.y + b.h - k],
  ]) {
    let navy = false
    for (let y = cy; y < cy + k && !navy; y++) {
      for (let x = cx; x < cx + k && !navy; x++) {
        const o = (y * img.width + x) * 4
        navy = isItemBg(img.data[o], img.data[o + 1], img.data[o + 2], n)
      }
    }
    if (navy) corners++
  }
  return corners >= 3
}

/** An item background with some of its slot's tint in it: a gold-framed slot
 *  can lift the red of the navy (5, 6, 28) to (20, 11, 30). */
function tintedNavy(n: Navy): Navy {
  return { ...n, rg: n.rg + 8, gap: Math.max(4, n.gap - 6) }
}

/** How much of the corners of `b` is item background, give or take a slot's
 *  tint (0 to 1), or 0 when one of the four is mostly something else. A slot's
 *  background can end a few pixels short of the cell: a third of each corner
 *  is enough, with some of it untinted (the dimmed icons of empty slots reach
 *  the tinted range, too). */
function navyCorners(img: Rgba, b: Box, n: Navy): number {
  if (b.x < 0 || b.y < 0 || b.x + b.w > img.width || b.y + b.h > img.height) return 0
  const tinted = tintedNavy(n)
  const k = Math.max(2, Math.round(b.w * 0.15))
  let sum = 0
  for (const cx of [b.x, b.x + b.w - k]) {
    for (const cy of [b.y, b.y + b.h - k]) {
      let navy = 0
      let some = 0
      for (let y = cy; y < cy + k; y++) {
        for (let x = cx; x < cx + k; x++) {
          const o = (y * img.width + x) * 4
          if (isItemBg(img.data[o], img.data[o + 1], img.data[o + 2], n)) some++
          if (isItemBg(img.data[o], img.data[o + 1], img.data[o + 2], tinted)) navy++
        }
      }
      if (navy < 0.33 * k * k || some < 0.1 * k * k) return 0
      sum += navy
    }
  }
  return sum / (4 * k * k)
}

function median(v: number[]): number {
  const s = [...v].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

/** Distinct values of `v`, values within `tol` of each other merged (their mean). */
function cluster(v: number[], tol: number): number[] {
  const s = [...v].sort((a, b) => a - b)
  const out: number[][] = []
  for (const x of s) {
    const last = out[out.length - 1]
    if (last && x - last[last.length - 1] <= tol) last.push(x)
    else out.push([x])
  }
  return out.map((g) => Math.round(g.reduce((a, b) => a + b, 0) / g.length))
}

/** Smallest gap between neighbouring lattice values at least `min` apart. */
function pitch(lattice: number[], min: number, fallback: number): number {
  let best = Infinity
  for (let i = 1; i < lattice.length; i++) {
    const d = lattice[i] - lattice[i - 1]
    if (d >= min && d < best) best = d
  }
  return best < 2.2 * min ? best : fallback
}

/** Where a cell of `size` holding the span [a, a + len] can start along one
 *  axis, and how little speaks for each place. */
type Starts = { at: number; cost: number }[]

/**
 * A span about as long as a cell shows where the cell is; a lattice value
 * next to it is that place measured better. A shorter one is held by lattice
 * values, and by places up to two pitches away from them. Some special-tab
 * slots (the gold-framed ones) are a little larger than the plain cells, so
 * the span may reach somewhat past the cell.
 *
 * The sections of a special tab have their own rows and columns, and those of
 * several can hold a short span: `away` says how far the nearest cell on a
 * lattice value is, and the nearer, the likelier. `step` is the pitch there.
 */
function starts(a: number, len: number, lattice: number[], size: number, away: (c: number) => number, step: (c: number) => number): Starts {
  const out: Starts = []
  if (len >= size - 3) {
    for (const at of lattice) if (at <= a + 3 && a + len <= at + size + 3) out.push({ at, cost: Math.abs(at + size / 2 - a - len / 2) })
    return out.length ? out : [{ at: Math.round(a + len / 2 - size / 2), cost: 0 }]
  }
  for (const c of lattice) {
    for (let k = -2; k <= 2; k++) {
      const pitch = k ? step(c) : 0
      const at = c + k * pitch
      if (at > a + 4 || a + len > at + size * 1.12 + 4) continue
      out.push({ at, cost: away(c) + Math.abs(k) * pitch + Math.max(0, at - a) + Math.max(0, a + len - at - size) })
    }
  }
  return out
}

/** The grid row (its lattice start) whose span holds `center`, of the rows
 *  where a whole cell showed: an extrapolated row could cut through the cells
 *  of a tab section with its own offset. */
function rowOf(center: number, rows: number[], size: number): number | null {
  // Rows of sections side by side can overlap: the one centred nearest.
  let best: number | null = null
  for (const c of rows) {
    if (c - 3 > center || center > c + size + 3) continue
    if (best === null || Math.abs(center - c - size / 2) < Math.abs(center - best - size / 2)) best = c
  }
  return best
}

function overlap(a: Box, b: Box): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? (w * h) / Math.min(a.w * a.h, b.w * b.h) : 0
}

function contains(outer: Box, inner: Box): boolean {
  return inner.x >= outer.x - 1 && inner.y >= outer.y - 1 && inner.x + inner.w <= outer.x + outer.w + 1 && inner.y + inner.h <= outer.y + outer.h + 1
}

/** Whether `g` reaches into a corner of the cell `b`, as item background does.
 *  In a dark frame the pictures of a special tab's empty slots pass for it,
 *  too, but end well short of the slot's edges. */
function inCorner(g: Box, b: Box): boolean {
  const near = (p: number, q: number) => Math.abs(p - q) <= 2
  return (near(g.x, b.x) || near(g.x + g.w, b.x + b.w)) && (near(g.y, b.y) || near(g.y + g.h, b.y + b.h))
}

export interface Cells {
  /** Item boxes in frame px, top to bottom, left to right. */
  items: Cell[]
  /** Side of one stash cell in frame px (0 when nothing was found). */
  cell: number
  /** The item background range used. */
  navy: Navy
}

/** The items in the stash panel of `img` (a full game frame), on the item
 *  background range `navy`. The slots of a tab in `layouts` are known; what
 *  lies outside of them, or in another tab, is worked out from the picture. */
export function findItems(img: Rgba, area: Box = panelRect(img.width, img.height), navy: Navy = NAVY, layouts: Layout[] = LAYOUTS, ui: Ui = 'mouse'): Cells {
  const found = blobs(img, area, navy)
  const tab = fitLayout(img, found, navy, layouts, ui)
  const all = tab?.rest ?? found
  // A cell whose navy shows as one piece: a solid-ish square.
  const minSide = Math.max(16, area.h / 40)
  const squares = all.filter((b) => b.w >= minSide && Math.abs(b.w - b.h) <= 3 && b.n >= 0.25 * b.w * b.h && framesIcon(img, b, navy))
  // With no such square (a tab holding one item whose icon splits its navy),
  // the cell size follows from the game height.
  const size = tab?.size ?? (squares.length ? median(squares.map((b) => b.w)) : Math.round(CELL * img.height))

  // Whole items: about one cell, or a multiple of it for larger items.
  const items: Cell[] = all
    .filter((b) => b.w >= 0.85 * size && b.h >= 0.85 * size && b.n >= 0.15 * b.w * b.h)
    .map(({ x, y, w, h }) => ({ x, y, w, h }))
  if (tab) items.unshift(...tab.cells)
  const singles = items.filter((b) => Math.abs(b.w - size) <= 3 && Math.abs(b.h - size) <= 3)
  const xs = cluster(
    singles.map((b) => b.x),
    3,
  )
  const ys = cluster(
    singles.map((b) => b.y),
    3,
  )
  const stepX = pitch(xs, size * 0.95, size + 2)
  const stepY = pitch(ys, size * 0.95, size + 2)

  // Pieces of cells whose icon split the navy. Group the pieces that fit in
  // one cell, then snap each group onto the grid; a group off the grid (a tab
  // section with its own offset) is kept when it spans most of a cell.
  const minPiece = Math.max(40, size * size * 0.02)
  // Smaller ones only complete a group: a wide icon in a gold-framed slot can
  // leave one large piece on a side and slivers at the other corners.
  const minSliver = Math.max(20, size * size * 0.01)
  const pieces = all
    .filter((b) => b.n >= minSliver && b.w <= size + 3 && b.h <= size + 3 && !items.some((it) => contains(it, b)))
    .sort((a, b) => b.n - a.n)
  // A piece belongs to the grid row its centre lies in. A glowing icon (a
  // Greater rune) leaves navy only in the corners of its cell: the bottom
  // pieces of one cell and the top pieces of the cell below would fit in one
  // cell's span too. (Columns are no help: tab sections side by side and one
  // above the other have their own column offsets.) Within a row, or among
  // the pieces in no known row, the pieces that fit in one cell are grouped.
  const rows = new Map<number | null, Blob[]>()
  for (const p of pieces) {
    const row = rowOf(p.y + p.h / 2, ys, size)
    rows.set(row, [...(rows.get(row) ?? []), p])
  }
  // Pieces of one cell can also fit in a cell's span with a piece of the
  // cell beside it (the right pieces of one with the left strip of the next).
  // A cell's pieces together span about the whole cell: a piece joins the
  // group it makes the most cell-like.
  const groups: Box[] = []
  for (const row of rows.values()) {
    const inRow: Box[] = []
    for (const p of row) {
      let g: Box | null = null
      let best = Infinity
      for (const q of inRow) {
        const w = Math.max(q.x + q.w, p.x + p.w) - Math.min(q.x, p.x)
        const h = Math.max(q.y + q.h, p.y + p.h) - Math.min(q.y, p.y)
        if (w > size + 3 || h > size + 3) continue
        const off = Math.abs(size - w) + Math.abs(size - h)
        if (off < best) {
          best = off
          g = q
        }
      }
      if (g) {
        const x1 = Math.max(g.x + g.w, p.x + p.w)
        const y1 = Math.max(g.y + g.h, p.y + p.h)
        g.x = Math.min(g.x, p.x)
        g.y = Math.min(g.y, p.y)
        g.w = x1 - g.x
        g.h = y1 - g.y
      } else if (p.n >= minPiece) inRow.push({ x: p.x, y: p.y, w: p.w, h: p.h })
    }
    groups.push(...inRow)
  }
  // Largest first: a small piece can fall in the row of a tab section beside
  // its cell (rows of sections side by side overlap), so it forms a group of
  // its own; once its cell is placed, a group inside that cell is one of its
  // pieces, not another cell half over it.
  groups.sort((a, b) => b.w * b.h - a.w * a.h)
  for (const g of groups) {
    if (items.some((it) => contains(it, g))) continue
    const inColumn = (c: number) => singles.filter((s) => Math.abs(s.x - c) <= 3)
    const inLine = (c: number) => singles.filter((s) => Math.abs(s.y - c) <= 3)
    const columns = starts(
      g.x, g.w, xs, size,
      (c) => Math.min(...inColumn(c).map((s) => Math.abs(s.y - g.y))),
      (c) => pitch([c, ...inColumn(c).flatMap((s) => inLine(s.y)).map((s) => s.x)].sort((a, b) => a - b), size * 0.95, stepX),
    )
    const lines = starts(
      g.y, g.h, ys, size,
      (c) => Math.min(...inLine(c).map((s) => Math.abs(s.x - g.x))),
      (c) => pitch([c, ...inLine(c).flatMap((s) => inColumn(s.x)).map((s) => s.y)].sort((a, b) => a - b), size * 0.95, stepY),
    )
    // The likeliest place that is not partly another item's.
    let spot: { x: number; y: number; cost: number } | null = null
    for (const { at: x, cost: cx } of columns) {
      for (const { at: y, cost: cy } of lines) {
        if (spot && cx + cy >= spot.cost) continue
        const over = Math.max(0, ...items.map((it) => overlap(it, { x, y, w: size, h: size })))
        if (over <= 0.1 || over > 0.5) spot = { x, y, cost: cx + cy }
      }
    }
    let cell: Box | null = null
    if (spot) {
      const { x: cx, y: cy } = spot
      // A group spanning a whole cell's height shows where the cell is: a
      // row extrapolated with another tab section's pitch can be several
      // pixels off it, and a box reaching above the cell puts its stack size
      // too low to be read. (Not across: gold-framed slots are wider than
      // their navy, and the lattice places them.) So does a group reaching
      // out of the bottom of the extrapolated cell.
      const x = Math.round(cx)
      const shows = Math.abs(g.h - size) <= 3 || g.y + g.h > cy + size + 3
      const y = !ys.includes(cy) && shows && Math.abs(cy - g.y) > 3 ? g.y : Math.round(cy)
      cell = { x, y, w: Math.max(size, g.x + g.w - x), h: Math.max(size, g.y + g.h - y) }
    }
    else if (g.w >= 0.75 * size && g.h >= 0.75 * size) {
      // Pieces reach the cell edges where the icon leaves navy showing: trust
      // an edge the group reaches, else centre the cell on the group.
      const x = g.w >= size - 3 ? g.x : Math.round(g.x + g.w / 2 - size / 2)
      const y = g.h >= size - 3 ? g.y : Math.round(g.y + g.h / 2 - size / 2)
      cell = { x, y, w: size, h: size }
    }
    if (!cell || items.some((it) => overlap(it, cell) > 0.5)) continue
    if (tab && !inCorner(g, cell)) continue
    items.push(cell)
    // A cell that showed its place tells where its row or column is, when the
    // other one is known: in a dark frame an empty slot can look like a cell.
    if (g.w < size - 3 || g.h < size - 3) continue
    const column = inColumn(cell.x).length > 0
    const line = inLine(cell.y).length > 0
    if (!column && !line) continue
    singles.push(cell)
    if (!column) xs.push(cell.x)
    if (!line) ys.push(cell.y)
  }

  // A gold-framed slot's tint can take most of the navy out of the range, and
  // a glowing icon covers the rest but for scraps in the corners, each too
  // small to start a group: a scrap is a corner of a cell when all four
  // corners of that cell are navy, give or take the tint.
  const slots: { box: Box; share: number }[] = []
  for (const b of all) {
    if (b.n < 0.005 * size * size || b.w > size + 3 || b.h > size + 3 || items.some((it) => contains(it, b))) continue
    for (const x of [b.x, b.x + b.w - size]) {
      for (const y of [b.y, b.y + b.h - size]) {
        const box = { x, y, w: size, h: size }
        const share = navyCorners(img, box, navy)
        if (share) slots.push({ box, share })
      }
    }
  }
  // Each scrap places the cell a few pixels differently (a gold-framed slot is
  // a little larger than its icon): the middle of the best fits.
  slots.sort((a, b) => b.share - a.share)
  for (const { box, share } of slots) {
    if (items.some((it) => overlap(it, box) > 0.1)) continue
    const same = slots.filter((s) => s.share === share && overlap(s.box, box) > 0.5).map((s) => s.box)
    const mean = (v: number[]) => Math.round(v.reduce((a, b) => a + b, 0) / v.length)
    items.push({ ...box, x: mean(same.map((s) => s.x)), y: mean(same.map((s) => s.y)) })
  }

  items.sort((a, b) => a.y - b.y || a.x - b.x)
  return { items, cell: size, navy }
}
