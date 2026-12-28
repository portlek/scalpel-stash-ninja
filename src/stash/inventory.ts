/**
 * The character's inventory: 12 x 5 cells at a fixed place in the bottom right
 * of the window, on the same item background as the stash. A Titan with
 * Colossal Capacity has 20 more, in a block to the left of it.
 *
 * Both are plain grids, so they are found by the lines between their cells,
 * which also tells whether the inventory is open. With the cells known, the
 * item background only has to say which of them are filled.
 */

import type { Box, Rgba } from '../core/image'
import { NAVY, type Navy } from '../core/tone'
import { type Cells, blobs, CELL } from './detect'

/** The grid as fractions of the game height (measured at 1440p): `right` is
 *  its left edge's distance from the window's right edge. */
const GRID = { cols: 12, rows: 5, right: 864.3 / 1440, top: 787.5 / 1440, pitch: 70.17 / 1440 }
/** The shapes the Titan's block of 20 cells can have. */
const EXTRA = [
  { cols: 4, rows: 5 },
  { cols: 5, rows: 4 },
]
/** Where the block is looked for, in cells: this far left of the grid, and
 *  this far above and below it. */
const AROUND = { left: 5.5, up: 0.5, down: 0.5 }
/** How far (frame px) the grid can be off its measured place. */
const DRIFT = 3
/** A line is this many times as bright as the cells on both sides of it. */
const LINE = 1.15
/** The share of a grid's inner lines that must show. Items larger than one
 *  cell hide the lines they lie on: a grid packed with them keeps about half. */
const LINES = 0.5
/** The Titan's block has fewer lines and could be anywhere in its area. */
const EXTRA_LINES = 0.7
/** The least item background in a filled cell (share of the cell), and how
 *  much of the cell's width and height it spans. */
const FILLED = { navy: 0.04, span: 0.75 }

/** The inventory's 12 x 5 grid in frame px. */
export function gridRect(width: number, height: number): Box {
  const x = Math.round(width - GRID.right * height)
  const y = Math.round(GRID.top * height)
  return { x, y, w: Math.min(width - x, Math.round(GRID.cols * GRID.pitch * height)), h: Math.min(height - y, Math.round(GRID.rows * GRID.pitch * height)) }
}

/** The part of the window the inventory's items can be in: the grid, and
 *  around it where a Titan's extra cells can be. */
export function inventoryRect(width: number, height: number): Box {
  const g = gridRect(width, height)
  const pitch = GRID.pitch * height
  const x = Math.max(0, Math.round(g.x - AROUND.left * pitch))
  const y = Math.max(0, Math.round(g.y - AROUND.up * pitch))
  return { x, y, w: g.x + g.w - x, h: Math.min(height, Math.round(g.y + g.h + AROUND.down * pitch)) - y }
}

/** A grid of square cells `pitch` apart, its top-left corner at `x`, `y`. */
interface Grid {
  x: number
  y: number
  cols: number
  rows: number
}

/** Sums of brightness over any box inside `area`, in constant time. */
function sums(img: Rgba, area: Box): (x0: number, y0: number, x1: number, y1: number) => number {
  const W = area.w + 1
  const t = new Float64Array(W * (area.h + 1))
  for (let y = 0; y < area.h; y++) {
    let row = 0
    for (let x = 0; x < area.w; x++) {
      const o = ((area.y + y) * img.width + area.x + x) * 4
      row += img.data[o] + img.data[o + 1] + img.data[o + 2]
      t[(y + 1) * W + x + 1] = t[y * W + x + 1] + row
    }
  }
  const cx = (x: number) => Math.max(0, Math.min(area.w, x - area.x))
  const cy = (y: number) => Math.max(0, Math.min(area.h, y - area.y))
  return (x0, y0, x1, y1) => t[cy(y1) * W + cx(x1)] - t[cy(y0) * W + cx(x1)] - t[cy(y1) * W + cx(x0)] + t[cy(y0) * W + cx(x0)]
}

/** The `cols` x `rows` grid in `area` whose inner lines show best, its corner
 *  within `from`; null when fewer than `share` of them show. */
function findGrid(img: Rgba, area: Box, from: Box, { cols, rows }: { cols: number; rows: number }, pitch: number, share: number): (Grid & { shown: number }) | null {
  const sum = sums(img, area)
  const away = Math.max(3, Math.round(pitch * 0.07))
  // How far a line stands out from both of its sides, capped so that one
  // bright edge does not outweigh several lines.
  const contrast = (strip: (d: number) => number) =>
    Math.min(2, Math.max(strip(-1), strip(0), strip(1)) / Math.max(1, strip(-away), strip(away)))
  let best: (Grid & { shown: number; score: number }) | null = null
  for (let y = from.y; y <= from.y + from.h; y++) {
    for (let x = from.x; x <= from.x + from.w; x++) {
      const x1 = Math.round(x + cols * pitch)
      const y1 = Math.round(y + rows * pitch)
      let shown = 0
      let score = 0
      const count = (c: number) => {
        if (c < LINE) return
        shown++
        score += c
      }
      for (let c = 1; c < cols; c++) {
        const at = Math.round(x + c * pitch)
        count(contrast((d) => sum(at + d, y, at + d + 1, y1)))
      }
      for (let r = 1; r < rows; r++) {
        const at = Math.round(y + r * pitch)
        count(contrast((d) => sum(x, at + d, x1, at + d + 1)))
      }
      if (shown >= share * (cols + rows - 2) && (!best || score > best.score)) best = { x, y, cols, rows, shown, score }
    }
  }
  return best
}

/** The items in `grid`: each cell its background shows in, cells it joins
 *  taken together. */
function itemsIn(img: Rgba, grid: Grid, pitch: number, cell: number, navy: Navy): Box[] {
  const { cols, rows } = grid
  const area = { x: Math.round(grid.x), y: Math.round(grid.y), w: Math.round(cols * pitch), h: Math.round(rows * pitch) }
  area.w = Math.min(area.w, img.width - area.x)
  area.h = Math.min(area.h, img.height - area.y)
  // Cells joined into items: each points to another of its item, or itself.
  const of = Array.from({ length: cols * rows }, (_, k) => k)
  const root = (k: number): number => (of[k] === k ? k : root(of[k]))
  const parts = blobs(img, area, navy).filter((b) => b.n >= 6)
  // The first and last cell of a stretch, a few pixels over a line forgiven.
  const slack = 0.06 * pitch
  const range = (a: number, len: number, n: number): [number, number] => {
    const first = Math.min(n - 1, Math.max(0, Math.floor((a + Math.min(slack, len / 2)) / pitch)))
    return [first, Math.max(first, Math.min(n - 1, Math.floor((a + len - Math.min(slack, len / 2)) / pitch)))]
  }
  const placed = parts.map((b) => {
    const [c0, c1] = range(b.x - grid.x, b.w, cols)
    const [r0, r1] = range(b.y - grid.y, b.h, rows)
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) of[root(r * cols + c)] = root(r0 * cols + c0)
    return { b, at: r0 * cols + c0 }
  })
  const items = new Map<number, { c0: number; c1: number; r0: number; r1: number; n: number; x0: number; x1: number; y0: number; y1: number }>()
  for (const { b, at } of placed) {
    const k = root(at)
    const it = items.get(k) ?? { c0: cols, c1: 0, r0: rows, r1: 0, n: 0, x0: Infinity, x1: 0, y0: Infinity, y1: 0 }
    it.n += b.n
    it.x0 = Math.min(it.x0, b.x)
    it.x1 = Math.max(it.x1, b.x + b.w)
    it.y0 = Math.min(it.y0, b.y)
    it.y1 = Math.max(it.y1, b.y + b.h)
    items.set(k, it)
  }
  for (let k = 0; k < cols * rows; k++) {
    const it = items.get(root(k))
    if (!it) continue
    it.c0 = Math.min(it.c0, k % cols)
    it.c1 = Math.max(it.c1, k % cols)
    it.r0 = Math.min(it.r0, Math.floor(k / cols))
    it.r1 = Math.max(it.r1, Math.floor(k / cols))
  }
  return [...items.values()].flatMap((it) => {
    const w = Math.round((it.c1 - it.c0) * pitch) + cell
    const h = Math.round((it.r1 - it.r0) * pitch) + cell
    const filled = it.n >= FILLED.navy * w * h && it.x1 - it.x0 >= FILLED.span * w && it.y1 - it.y0 >= FILLED.span * h
    return filled ? [{ x: Math.round(grid.x + it.c0 * pitch), y: Math.round(grid.y + it.r0 * pitch), w, h }] : []
  })
}

/** The items in the inventory of `img` (a full game frame), on the item
 *  background range `navy`; none when the inventory is closed. */
export function findInventory(img: Rgba, navy: Navy = NAVY): Cells {
  const cell = Math.round(CELL * img.height)
  const pitch = GRID.pitch * img.height
  const rect = gridRect(img.width, img.height)
  const near = { x: rect.x - DRIFT, y: rect.y - DRIFT, w: 2 * DRIFT, h: 2 * DRIFT }
  const all = inventoryRect(img.width, img.height)
  const main = findGrid(img, all, near, GRID, pitch, LINES)
  if (!main) return { items: [], cell, navy }
  // The measured place is right to a fraction of a pixel; the lines only
  // confirm it, unless they are somewhere else.
  const exact = { ...main, x: img.width - GRID.right * img.height, y: GRID.top * img.height }
  const grids: Grid[] = [Math.abs(exact.x - main.x) <= 1.5 && Math.abs(exact.y - main.y) <= 1.5 ? exact : main]
  const extra = EXTRA.map((shape) => {
    const from = { x: all.x, y: all.y, w: Math.floor(rect.x - all.x - shape.cols * pitch), h: Math.floor(all.h - shape.rows * pitch) }
    return from.w >= 0 && from.h >= 0 ? findGrid(img, all, from, shape, pitch, EXTRA_LINES) : null
  }).reduce((a, b) => (b && (!a || b.shown > a.shown) ? b : a), null)
  if (extra) grids.push(extra)
  const items = grids.flatMap((g) => itemsIn(img, g, pitch, cell, navy))
  items.sort((a, b) => a.y - b.y || a.x - b.x)
  return { items, cell, navy }
}
