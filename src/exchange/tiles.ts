/**
 * Finds the item tiles of the Currency Exchange's "I Want" / "I Have" window: a
 * grid of wide boxes, darker than the page, each with an icon and a name. Every
 * box has a thin light frame with a dark line inside it, so its top and bottom
 * are long steps from light to dark. Only the ratio of the two is looked at: it
 * survives a brighter or darker picture.
 */

import type { Box, Rgba } from '../core/image'

/** A light line is at least this many times as bright as the dark one beside it. */
const STEP = 1.4
/** Widths of a tile, as fractions of the frame's height: 287 px at 1440p. The
 *  game has buttons of the same shape, but larger or smaller ones. */
const WIDTH = { min: 0.18, max: 0.22 }
/** Width over height of a tile, and how far it can be off (thin lines blur when
 *  the game runs at a low resolution). */
const SHAPE = 287 / 54
const SHAPE_OFF = 0.12
/** The part of a tile's height its frame must be seen on, on both sides. */
const SIDES = 0.7
/** Fewer tiles than this could be anything. */
const MIN_TILES = 2

interface Edge {
  x0: number
  x1: number
  y: number
}

/** Long horizontal steps from a light line to a dark one `dir` px rows further. */
function edges(light: Uint8Array, width: number, height: number, dir: 1 | -1): Edge[] {
  const minRun = Math.round(WIDTH.min * height)
  const gap = Math.max(3, Math.round(height * 0.004))
  const out: Edge[] = []
  for (let y = 2; y < height - 2; y++) {
    const row = y * width
    const near = row + dir * width
    const far = near + dir * width
    let start = -1
    let last = -1
    let hits = 0
    const end = () => {
      // A step that is there only here and there is no frame.
      if (start >= 0 && last + 1 - start >= minRun && hits >= 0.8 * (last + 1 - start)) out.push({ x0: start, x1: last + 1, y })
    }
    for (let x = 0; x < width; x++) {
      const dark = Math.min(light[near + x], light[far + x])
      if (light[row + x] < 14 || light[row + x] < STEP * dark) continue
      if (start < 0 || x - last > gap) {
        end()
        start = x
        hits = 0
      }
      last = x
      hits++
    }
    end()
  }
  return out
}

/** Whether the frame goes on down the sides of `b`: the part of its rows with a
 *  light column at the left and at the right end, and a dark one inside it. */
function hasSides(light: Uint8Array, width: number, { x, y, w, h }: Box): boolean {
  const slack = 2
  const steps = (at: number, inward: 1 | -1) => {
    let n = 0
    for (let yy = y + 3; yy < y + h - 3; yy++) {
      for (let c = at - slack; c <= at + slack; c++) {
        const o = yy * width + c
        if (c < 2 || c > width - 3 || light[o] < 14 || light[o] < STEP * Math.min(light[o + inward], light[o + 2 * inward])) continue
        n++
        break
      }
    }
    return n / (h - 6)
  }
  return Math.min(steps(x, 1), steps(x + w - 1, -1)) >= SIDES
}

const median = (xs: number[]) => xs.slice().sort((a, b) => a - b)[xs.length >> 1]

/** The whole tiles on screen, row by row; none when the window is not open. A
 *  tile the scrolling cuts off is left out. */
export function findTiles(img: Rgba): Box[] {
  const { width, height, data } = img
  const light = new Uint8Array(width * height)
  for (let i = 0, o = 0; i < light.length; i++, o += 4) light[i] = (data[o] * 77 + data[o + 1] * 150 + data[o + 2] * 29) >> 8

  const tops = edges(light, width, height, 1)
  if (tops.length < MIN_TILES) return []
  const bottoms = edges(light, width, height, -1)
  const found: Box[] = []
  for (const t of tops) {
    const w = t.x1 - t.x0
    if (w > WIDTH.max * height) continue
    const near = (a: number, b: number) => Math.abs(a - b) <= 0.03 * w
    const b = bottoms.find((e) => Math.abs(e.y + 1 - t.y - w / SHAPE) <= (SHAPE_OFF * w) / SHAPE && near(e.x0, t.x0) && near(e.x1, t.x1))
    // The rows beside a frame can pass for it too: the first pair is enough.
    if (!b || found.some((f) => near(f.x, t.x0) && Math.abs(f.y - t.y) < f.h / 2)) continue
    const tile = { x: t.x0, y: t.y, w, h: b.y + 1 - t.y }
    if (hasSides(light, width, tile)) found.push(tile)
  }
  if (found.length < MIN_TILES) return []
  const w = median(found.map((f) => f.w))
  const tiles = found.filter((f) => Math.abs(f.w - w) <= 0.04 * w)
  if (tiles.length < MIN_TILES) return []
  return tiles.sort((a, b) => (Math.abs(a.y - b.y) < a.h / 2 ? a.x - b.x : a.y - b.y))
}
