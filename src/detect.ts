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

import type { Rgba } from './signature'

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** The stash panel, as fractions of the game height (the UI scales with
 *  height and is anchored to the left edge): x from 0, y from the tab
 *  headers to below the largest tab layout. */
export const PANEL = { x0: 0, x1: 0.64, y0: 0.08, y1: 0.8 }

/** Side of a plain stash cell, as a fraction of the game height (69 px at 1440p). */
export const CELL = 69 / 1440

export function panelRect(width: number, height: number): Box {
  const x = Math.round(PANEL.x0 * height)
  const y = Math.round(PANEL.y0 * height)
  return {
    x,
    y,
    w: Math.min(width, Math.round(PANEL.x1 * height)) - x,
    h: Math.min(height, Math.round(PANEL.y1 * height)) - y,
  }
}

/** Right edge of the stash panel itself (the read area reaches a little past it). */
export function stashRight(width: number, height: number): number {
  const r = panelRect(width, height)
  return Math.min(width, Math.round(r.x + r.w - 0.03 * height))
}

/** The item background colour: blue well above red and green, all dark. */
export function isItemBg(r: number, g: number, b: number): boolean {
  const rg = Math.max(r, g)
  return b >= 18 && b <= 60 && rg <= 14 && b - rg >= 14
}

interface Blob extends Box {
  /** Navy pixels in the blob. */
  n: number
}

/** 4-connected navy areas inside `area`. */
export function blobs(img: Rgba, area: Box): Blob[] {
  const { x: ax, y: ay, w: W, h: H } = area
  const mask = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const o = ((ay + y) * img.width + ax + x) * 4
      if (isItemBg(img.data[o], img.data[o + 1], img.data[o + 2])) mask[y * W + x] = 1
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
function framesIcon(img: Rgba, b: Box): boolean {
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
        navy = isItemBg(img.data[o], img.data[o + 1], img.data[o + 2])
      }
    }
    if (navy) corners++
  }
  return corners >= 3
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

/** Lattice start that holds the span [a, a + len] in a cell of `size`, trying
 *  known lattice values first, then values up to two pitches away from them.
 *  Some special-tab slots (the gold-framed ones) are a little larger than the
 *  plain cells, so the span may reach somewhat past the cell. */
function snap(a: number, len: number, lattice: number[], step: number, size: number): number | null {
  const fits = (c: number) => c <= a + 4 && a + len <= c + size * 1.12 + 4
  for (const c of lattice) if (fits(c)) return c
  for (let k = 1; k <= 2; k++) {
    for (const c of lattice) {
      if (fits(c - k * step)) return c - k * step
      if (fits(c + k * step)) return c + k * step
    }
  }
  return null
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

export interface Cells {
  /** Item boxes in frame px, top to bottom, left to right. */
  items: Box[]
  /** Side of one stash cell in frame px (0 when nothing was found). */
  cell: number
}

/** The items in the stash panel of `img` (a full game frame). */
export function findItems(img: Rgba, area: Box = panelRect(img.width, img.height)): Cells {
  const all = blobs(img, area)
  // A cell whose navy shows as one piece: a solid-ish square.
  const minSide = Math.max(16, area.h / 40)
  const squares = all.filter((b) => b.w >= minSide && Math.abs(b.w - b.h) <= 3 && b.n >= 0.25 * b.w * b.h && framesIcon(img, b))
  // With no such square (a tab holding one item whose icon splits its navy),
  // the cell size follows from the game height.
  const size = squares.length ? median(squares.map((b) => b.w)) : Math.round(CELL * img.height)

  // Whole items: about one cell, or a multiple of it for larger items.
  const items: Box[] = all
    .filter((b) => b.w >= 0.85 * size && b.h >= 0.85 * size && b.n >= 0.15 * b.w * b.h)
    .map(({ x, y, w, h }) => ({ x, y, w, h }))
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
  const pieces = all
    .filter((b) => b.n >= minPiece && b.w <= size + 3 && b.h <= size + 3 && !items.some((it) => contains(it, b)))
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
      } else inRow.push({ x: p.x, y: p.y, w: p.w, h: p.h })
    }
    groups.push(...inRow)
  }
  for (const g of groups) {
    const cx = snap(g.x, g.w, xs, stepX, size)
    const cy = snap(g.y, g.h, ys, stepY, size)
    let cell: Box | null = null
    if (cx !== null && cy !== null) {
      const x = Math.round(cx)
      const y = Math.round(cy)
      cell = { x, y, w: Math.max(size, g.x + g.w - x), h: Math.max(size, g.y + g.h - y) }
    }
    else if (g.w >= 0.75 * size && g.h >= 0.75 * size) {
      // Pieces reach the cell edges where the icon leaves navy showing: trust
      // an edge the group reaches, else centre the cell on the group.
      const x = g.w >= size - 3 ? g.x : Math.round(g.x + g.w / 2 - size / 2)
      const y = g.h >= size - 3 ? g.y : Math.round(g.y + g.h / 2 - size / 2)
      cell = { x, y, w: size, h: size }
    }
    if (cell && !items.some((it) => overlap(it, cell) > 0.5)) items.push(cell)
  }

  items.sort((a, b) => a.y - b.y || a.x - b.x)
  return { items, cell: size }
}
