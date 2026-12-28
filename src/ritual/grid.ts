/**
 * The reward grid of the Ritual window ("Favours"): 12 x 10 cells. The window
 * scales with the game height and keeps its height on screen, but moves
 * sideways (it is centred in the space the open side panels leave), so the
 * grid is found by the lines between its cells.
 */

import type { Box, Rgba } from '../core/image'
import { ITEM_BG } from '../core/signature'

export const COLS = 12
export const ROWS = 10
/** As fractions of the game height, measured at 1440p. */
const TOP = 355.3 / 1440
const PITCH = 70.17 / 1440
/** How far (px at 1440p) the grid can be above or below its measured place. */
const DRIFT = 4
/** A line counts when it is this much brighter (r + g + b) than the cells on
 *  both sides of it; the darkest ones (an empty cell to an empty cell) are
 *  about 100 brighter. */
const LINE = 25
/** The lines must show in this many rows of cells, at least so many of the 13
 *  in each. Items hide some: beside three columns of them, 9 to 12 show. The
 *  inventory's grid has the same cells, but reaches only the lower rows. */
const SHOWN = { rows: 8, lines: 5 }

/** A stash tab of 12 columns has the same cells at the same height, at most
 *  this far from the screen's left edge. The Ritual window is nearer the
 *  middle, whatever else is open: 408 px in at 2560x1440, 280 at 16:10. */
const STASH = 80 / 1440

export interface Grid {
  x: number
  y: number
  /** Side of a cell in px, its line included. */
  pitch: number
}

export function cellBox(g: Grid, col: number, row: number, w = 1, h = 1): Box {
  const x = Math.round(g.x + col * g.pitch)
  const y = Math.round(g.y + row * g.pitch)
  return { x, y, w: Math.round(g.x + (col + w) * g.pitch) - x, h: Math.round(g.y + (row + h) * g.pitch) - y }
}

/** The reward grid in a full game frame, or null when the window is not open. */
export function findGrid(img: Rgba): Grid | null {
  const { width: W, height: H, data } = img
  const k = H / 1440
  const pitch = PITCH * H
  const top = TOP * H
  const drift = Math.ceil(DRIFT * k)
  const y0 = Math.max(0, Math.floor(top - drift))
  const y1 = Math.min(H, Math.ceil(top + ROWS * pitch + drift + 1))
  const side = Math.max(2, Math.round(4 * k))
  if (W < COLS * pitch + 2 * side) return null
  const lum = (x: number, y: number) => {
    const o = (y * W + x) * 4
    return data[o] + data[o + 1] + data[o + 2]
  }

  // Vertical lines: per column of pixels and row of cells, whether a line shows.
  const rowMid = Array.from({ length: ROWS }, (_, r) => [Math.round(top + (r + 0.15) * pitch), Math.round(top + (r + 0.85) * pitch)])
  const shows = Array.from({ length: ROWS }, () => new Uint8Array(W))
  for (let r = 0; r < ROWS; r++) {
    const [a, b] = rowMid[r]
    const mean = new Float64Array(W)
    for (let y = a; y < b; y++) for (let x = 0; x < W; x++) mean[x] += lum(x, y)
    for (let x = side; x < W - side; x++) {
      const here = Math.max(mean[x], mean[x - 1], mean[x + 1]) / (b - a)
      if (here - mean[x - side] / (b - a) > LINE && here - mean[x + side] / (b - a) > LINE) shows[r][x] = 1
    }
  }
  // The outer lines count too: without them the grid could sit one cell off.
  const inRow = (x: number, r: number) => {
    let n = 0
    for (let c = 0; c <= COLS; c++) n += shows[r][Math.round(x + c * pitch)]
    return n
  }
  const count = (x: number) => shows.reduce((n, _, r) => n + inRow(x, r), 0)
  let best = { x: 0, n: 0 }
  for (let x = side; x + COLS * pitch < W - side; x++) {
    const n = count(x)
    if (n > best.n) best = { x, n }
  }
  if (shows.filter((_, r) => inRow(best.x, r) >= SHOWN.lines).length < SHOWN.rows) return null
  if (best.x < STASH * H) return null
  // Lines are wider than a pixel: the middle of the equally good places.
  let last = best.x
  while (count(last + 1) >= best.n) last++
  let x = (best.x + last) / 2
  // Items hide the lines of the first columns, and the window's frame can look
  // like one (it glows red while deferring), so the grid can come out some
  // columns off. The game fills it from the left: it starts at the first
  // column that holds items.
  const itemsAt = (gx: number) => {
    if (gx < 0) return false
    const g = { x: gx, y: top, pitch }
    return Array.from({ length: ROWS }, (_, r) => share(img, cellBox(g, 0, r), isBackground)).some((n) => n > 0.12)
  }
  while (itemsAt(x - pitch)) x -= pitch
  for (const off of [0, 1, 2]) {
    if (!itemsAt(x + off * pitch)) continue
    x += off * pitch
    break
  }

  // Horizontal lines, at that place.
  const rowMean = new Float64Array(H)
  for (let y = y0; y < y1; y++) {
    let s = 0
    for (let px = Math.round(x + pitch * 0.1); px < x + COLS * pitch - 1; px++) s += lum(px, y)
    rowMean[y] = s
  }
  let bestY = { y: top, s: -Infinity }
  for (let d = -drift; d <= drift; d++) {
    let s = 0
    for (let r = 1; r < ROWS; r++) s += rowMean[Math.round(top + d + r * pitch)]
    if (s > bestY.s) bestY = { y: top + d, s }
  }
  return { x, y: bestY.y, pitch }
}

/** The navy PoE draws behind an item; empty cells are black. */
function isNavy(r: number, g: number, b: number): boolean {
  const rg = Math.max(r, g)
  return b >= 18 && b <= 60 && rg <= 22 && b - rg >= 10
}

/** The dark red it draws there instead when the character cannot use the item. */
function isRed(r: number, g: number, b: number): boolean {
  const gb = Math.max(g, b)
  return r >= 24 && r <= 60 && gb <= 14 && r - gb >= 18
}

const isBackground = (r: number, g: number, b: number) => isNavy(r, g, b) || isRed(r, g, b)

/** The image with the red background in the grid's cells made navy, like that
 *  of the icons it is compared with. */
export function withoutRed(img: Rgba, g: Grid): Rgba {
  let data: Uint8ClampedArray | null = null
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const b = cellBox(g, col, row)
      const red = share(img, b, isRed)
      // Red art on navy is left alone.
      if (red < 0.1 || red < 2 * share(img, b, isNavy)) continue
      data ??= new Uint8ClampedArray(img.data)
      for (let y = b.y; y < b.y + b.h; y++) {
        for (let x = b.x; x < b.x + b.w; x++) {
          const o = (y * img.width + x) * 4
          if (isRed(data[o], data[o + 1], data[o + 2])) data.set(ITEM_BG, o)
        }
      }
    }
  }
  return data ? { ...img, data } : img
}

/** Share of the pixels of a box for which `test` holds. */
function share(img: Rgba, b: Box, test: (r: number, g: number, b: number) => boolean): number {
  let n = 0
  for (let y = b.y; y < b.y + b.h; y++) {
    for (let x = b.x; x < b.x + b.w; x++) {
      const o = (y * img.width + x) * 4
      if (test(img.data[o], img.data[o + 1], img.data[o + 2])) n++
    }
  }
  return n / (b.w * b.h)
}

/** Which cells hold an item, `filled[row][col]`. */
export function readFilled(img: Rgba, g: Grid): boolean[][] {
  const m = Math.max(1, Math.round(g.pitch * 0.04))
  return Array.from({ length: ROWS }, (_, row) =>
    Array.from({ length: COLS }, (_, col) => {
      const b = cellBox(g, col, row)
      const inner = { x: b.x + m, y: b.y + m, w: b.w - 2 * m, h: b.h - 2 * m }
      // An icon can cover all of a middle cell: a cell with much that is not
      // near black holds an item too.
      return share(img, inner, isNavy) > 0.04 || share(img, inner, (r, gg, bb) => Math.max(r, gg, bb) > 45) > 0.25
    }),
  )
}

/** Whether the item in `b` is greyed out: what is bright enough to be its
 *  picture has no colour. Values above `clip` are as good as equal: what was
 *  clipped lost its colour. */
export function isGrey(img: Rgba, b: Box, clip = 255): boolean {
  const m = Math.round(b.w * 0.05)
  let bright = 0
  let coloured = 0
  for (let y = b.y + m; y < b.y + b.h - m; y++) {
    for (let x = b.x + m; x < b.x + b.w - m; x++) {
      const o = (y * img.width + x) * 4
      const max = Math.min(clip, Math.max(img.data[o], img.data[o + 1], img.data[o + 2]))
      if (max < 64) continue
      bright++
      if (max - Math.min(img.data[o], img.data[o + 1], img.data[o + 2]) > 0.22 * max) coloured++
    }
  }
  return bright > 0 && coloured < 0.06 * bright
}
