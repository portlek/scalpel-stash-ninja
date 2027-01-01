/**
 * The character's inventory: 12 x 5 cells at a fixed place in the bottom right
 * of the window, or beside its middle when playing with a controller, on the
 * same item background as the stash. A Titan with Colossal Capacity has 20
 * more, in a block to the left of it.
 *
 * Both are plain grids, so they are found by the lines between their cells,
 * which also tells whether the inventory is open. With the cells known, the
 * item background only has to say which of them are filled.
 */

import type { Box, Rgba } from '../core/image'
import type { Ui } from '../core/spot'
import { isItemBg, NAVY, type Navy } from '../core/tone'
import { type Cells, blobs, CELL } from './detect'

/** The grid, its place as fractions of the game height (measured at 1440p):
 *  `x` is its left edge's distance from the window's right edge, or with a
 *  controller from the window's middle. */
const SHAPE = { cols: 12, rows: 5 }
const GRID: Record<Ui, { x: number; top: number; pitch: number }> = {
  mouse: { x: -864.3 / 1440, top: 787.5 / 1440, pitch: 70.17 / 1440 },
  controller: { x: 257 / 1440, top: 879 / 1440, pitch: 72 / 1440 },
}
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
/** An icon lies over the line between two cells when it hides this share of it.
 *  In the captures of issue #5 a body armour hides 0.32 and more, and icons
 *  that stay in their own cells up to 0.08. */
const CROSSED = 0.2

/** The grid's top-left corner, to a fraction of a pixel. */
function corner(width: number, height: number, ui: Ui): { x: number; y: number } {
  const { x, top } = GRID[ui]
  return { x: (ui === 'mouse' ? width : width / 2) + x * height, y: top * height }
}

/** The inventory's 12 x 5 grid in frame px. */
export function gridRect(width: number, height: number, ui: Ui = 'mouse'): Box {
  const at = corner(width, height, ui)
  const x = Math.round(at.x)
  const y = Math.round(at.y)
  const pitch = GRID[ui].pitch * height
  return { x, y, w: Math.min(width - x, Math.round(SHAPE.cols * pitch)), h: Math.min(height - y, Math.round(SHAPE.rows * pitch)) }
}

/** The part of the window the inventory's items can be in: the grid, and
 *  around it where a Titan's extra cells can be. */
export function inventoryRect(width: number, height: number, ui: Ui = 'mouse'): Box {
  const g = gridRect(width, height, ui)
  const pitch = GRID[ui].pitch * height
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

/** How much of the line from (`x`, `y`), `len` px down or across, an icon hides:
 *  no line stands out there, and no item background is on either side. */
function hidden(img: Rgba, x: number, y: number, len: number, down: boolean, navy: Navy): number {
  const px = (along: number, off: number) => {
    const at = down ? (y + along) * img.width + x + off : (y + off) * img.width + x + along
    return [img.data[at * 4], img.data[at * 4 + 1], img.data[at * 4 + 2]] as const
  }
  const light = (p: readonly number[]) => p[0] + p[1] + p[2]
  let n = 0
  for (let i = 0; i < len; i++) {
    const [a, b] = [px(i, -3), px(i, 3)]
    if (isItemBg(...a, navy) || isItemBg(...b, navy)) continue
    if (Math.max(light(px(i, -1)), light(px(i, 0)), light(px(i, 1))) < LINE * Math.max(light(a), light(b))) n++
  }
  return n / len
}

/** The items in `grid`: each cell its background shows in, cells it joins
 *  taken together. `lined`: the lines are drawn over the background of larger
 *  items too, and only their icons join their cells. */
function itemsIn(img: Rgba, grid: Grid, pitch: number, cell: number, navy: Navy, lined: boolean): Box[] {
  const { cols, rows } = grid
  const area = { x: Math.round(grid.x), y: Math.round(grid.y), w: Math.round(cols * pitch), h: Math.round(rows * pitch) }
  area.w = Math.min(area.w, img.width - area.x)
  area.h = Math.min(area.h, img.height - area.y)
  // Cells joined into items: each points to another of its item, or itself.
  const of = Array.from({ length: cols * rows }, (_, k) => k)
  const root = (k: number): number => (of[k] === k ? k : root(of[k]))
  // A line can be about as navy as the background: looked for in each cell then.
  const inCell = (_: unknown, k: number): Box => {
    const x = Math.round(grid.x + (k % cols) * pitch) + 2
    const y = Math.round(grid.y + Math.floor(k / cols) * pitch) + 2
    return { x, y, w: Math.min(cell - 2, img.width - x), h: Math.min(cell - 2, img.height - y) }
  }
  const parts = (lined ? of.map(inCell) : [area]).flatMap((a) => blobs(img, a, navy)).filter((b) => b.n >= 6)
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
  if (lined) {
    const filled = new Set(placed.map(({ at }) => at))
    const join = (k: number, next: number, c: number, r: number, down: boolean) => {
      if (!filled.has(k) || !filled.has(next)) return
      if (hidden(img, Math.round(grid.x + c * pitch), Math.round(grid.y + r * pitch), cell, down, navy) >= CROSSED) of[root(next)] = root(k)
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const k = r * cols + c
        if (c + 1 < cols) join(k, k + 1, c + 1, r, true)
        if (r + 1 < rows) join(k, k + cols, c, r + 1, false)
      }
    }
  }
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

/** The 12 x 5 grid where `ui` has it; null when it is not there. */
function findMain(img: Rgba, ui: Ui) {
  const rect = gridRect(img.width, img.height, ui)
  const near = { x: rect.x - DRIFT, y: rect.y - DRIFT, w: 2 * DRIFT, h: 2 * DRIFT }
  return findGrid(img, inventoryRect(img.width, img.height, ui), near, SHAPE, GRID[ui].pitch * img.height, LINES)
}

/** Which interface `img` shows. With a controller the inventory is open
 *  whenever the stash is, so its grid tells; without one, a mouse. */
export function uiOf(img: Rgba): Ui {
  const controller = findMain(img, 'controller')
  return controller && controller.shown > (findMain(img, 'mouse')?.shown ?? 0) ? 'controller' : 'mouse'
}

/** The items in the inventory of `img` (a full game frame), on the item
 *  background range `navy`; none when the inventory is closed. */
export function findInventory(img: Rgba, navy: Navy = NAVY, ui: Ui = 'mouse'): Cells {
  const pitch = GRID[ui].pitch * img.height
  // The line between two cells is about a pixel wide at 1440p.
  const cell = ui === 'mouse' ? Math.round(CELL * img.height) : Math.round(pitch - img.height / 1440)
  const rect = gridRect(img.width, img.height, ui)
  const all = inventoryRect(img.width, img.height, ui)
  const main = findMain(img, ui)
  if (!main) return { items: [], cell, navy }
  // The measured place is right to a fraction of a pixel; the lines only
  // confirm it, unless they are somewhere else.
  const exact = { ...main, ...corner(img.width, img.height, ui) }
  const grids: Grid[] = [Math.abs(exact.x - main.x) <= 1.5 && Math.abs(exact.y - main.y) <= 1.5 ? exact : main]
  const extra = EXTRA.map((shape) => {
    const from = { x: all.x, y: all.y, w: Math.floor(rect.x - all.x - shape.cols * pitch), h: Math.floor(all.h - shape.rows * pitch) }
    return from.w >= 0 && from.h >= 0 ? findGrid(img, all, from, shape, pitch, EXTRA_LINES) : null
  }).reduce((a, b) => (b && (!a || b.shown > a.shown) ? b : a), null)
  if (extra) grids.push(extra)
  const items = grids.flatMap((g) => itemsIn(img, g, pitch, cell, navy, ui === 'controller'))
  items.sort((a, b) => a.y - b.y || a.x - b.x)
  return { items, cell, navy }
}
