/** From a game frame to the rewards in the Ritual window. */

import { readCountByTemplates } from '../core/count'
import type { TemplateReader } from '../core/digits'
import type { ItemRef } from '../core/icons'
import type { Box, Rgba } from '../core/image'
import { SummedImage } from '../core/signature'
import { isDeferred } from './deferred'
import { cellBox, COLS, findGrid, type Grid, isGrey, readFilled, ROWS, withoutRed } from './grid'
import { accept, type IconGroup, identify, type Match, type Size } from './identify'

export interface Reward {
  box: Box
  /** Its first cell and size, in cells. */
  col: number
  row: number
  w: number
  h: number
  unique: boolean
  /** Greyed out: it costs more tribute than there is, or the item filter hides it. */
  grey: boolean
  /** Deferred in an earlier Ritual or this one. */
  deferred: boolean
  /** What it can be: one item, or for a grey one the items of its shape. Empty when it was not recognised. */
  items: ItemRef[]
  count: number
  /** It may be a stack whose size could not be read: `count` is 1. */
  each: boolean
  /** For the log. */
  matches: Match[]
}

export interface Reading {
  grid: Grid
  rewards: Reward[]
}

/** A reading in steps: between them, what is recognised so far. */
export type Steps = Generator<Reading, Reading | null, void>

/** Goes through all steps at once. */
export function finish(steps: Steps): Reading | null {
  for (;;) {
    const step = steps.next()
    if (step.done) return step.value
  }
}

export const readRewards = (...args: Parameters<typeof rewardSteps>): Reading | null => finish(rewardSteps(...args))

/** The rewards of the open Ritual window, or null when it is not open. In a
 *  frame whose colours were taken back from a gain, values above `clip` were
 *  clipped, and `white` is the brightest there is. */
export function* rewardSteps(frame: Rgba, icons: IconGroup[], digits: TemplateReader, { clip, white } = { clip: 255, white: 255 }): Steps {
  const grid = findGrid(frame)
  if (!grid) return null
  const img = withoutRed(frame, grid)
  const taken = readFilled(img, grid).map((r) => r.map((filled) => !filled))
  const free = (col: number, row: number, w: number, h: number) => {
    if (col + w > COLS || row + h > ROWS) return false
    for (let r = row; r < row + h; r++) for (let c = col; c < col + w; c++) if (taken[r][c]) return false
    return true
  }
  const part = cellBox(grid, 0, 0, COLS, ROWS)
  const sums = new SummedImage(img, part.x - grid.pitch, part.y - grid.pitch, part.w + 2 * grid.pitch, part.h + 2 * grid.pitch)
  // By the cell the emblem would be in: items of many sizes can end there.
  const emblems = new Map<number, boolean>()
  const deferred = (col: number, row: number, w: number, h: number) => {
    const cell = (row + h - 1) * COLS + col + w - 1
    let is = emblems.get(cell)
    if (is === undefined) {
      is = isDeferred(sums, cellBox(grid, col, row, w, h), grid.pitch, img.height)
      emblems.set(cell, is)
    }
    return is
  }
  const sizes: Size[] = [
    { w: 1, h: 1, unique: false },
    ...new Map(icons.filter((i) => i.unique).map(({ w, h }) => [`${w}x${h}`, { w, h, unique: true }])).values(),
  ]

  const rewards: Reward[] = []
  const unknown: Pick<Reward, 'col' | 'row' | 'grey' | 'matches'>[] = []
  // The game fills the grid column by column: the first cell not taken yet is
  // the top left of an item.
  for (let col = 0; col < COLS; col++) {
    for (let row = 0; row < ROWS; row++) {
      if (taken[row][col]) continue
      const grey = isGrey(img, cellBox(grid, col, row), clip)
      // The orange ornaments of a unique would tell it apart, but how orange
      // they are depends on the capture: every size is tried instead, and the
      // nearest icon settles it.
      const places = sizes
        .filter(({ w, h }) => free(col, row, w, h))
        .map((size) => ({ ...size, box: cellBox(grid, col, row, size.w, size.h), deferred: deferred(col, row, size.w, size.h) }))
      const best = identify(sums, img.height, places, grey, icons)
      const items = best ? accept(best.matches, grey) : []
      if (!best || !items.length) {
        unknown.push({ col, row, grey, matches: best?.matches ?? [] })
        taken[row][col] = true
        continue
      }
      const { matches } = best
      const { w, h, box, unique } = best.place
      for (let r = row; r < row + h; r++) for (let c = col; c < col + w; c++) taken[r][c] = true
      // A stack size read without confidence is not multiplied by: the price
      // is then for one, and says so.
      const read = unique ? null : readCountByTemplates(img, box, digits, grey ? Math.min(150, white) : white)
      const each = !!read && !read.sure && read.count > 1
      const count = read?.sure ? read.count : 1
      rewards.push({ box, col, row, w, h, unique, grey, deferred: best.place.deferred, items, count, each, matches })
      yield { grid, rewards }
    }
  }

  // An unrecognised picture says nothing about its size: its cells that touch
  // are taken for one item.
  while (unknown.length) {
    const group = [unknown.shift()!]
    for (const cell of group) {
      for (let i = unknown.length - 1; i >= 0; i--) {
        if (Math.abs(unknown[i].col - cell.col) + Math.abs(unknown[i].row - cell.row) === 1) group.push(...unknown.splice(i, 1))
      }
    }
    const col = Math.min(...group.map((c) => c.col))
    const row = Math.min(...group.map((c) => c.row))
    const w = Math.max(...group.map((c) => c.col)) - col + 1
    const h = Math.max(...group.map((c) => c.row)) - row + 1
    const { grey, matches } = group[0]
    const box = cellBox(grid, col, row, w, h)
    rewards.push({ box, col, row, w, h, unique: false, grey, deferred: deferred(col, row, w, h), items: [], count: 1, each: false, matches })
  }
  return { grid, rewards }
}
