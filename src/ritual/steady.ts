/** Reads the Ritual window from a capture that shows all of it. A captured
 *  frame can be half updated: a band of it still shows the game from before the
 *  window opened, which hides rewards or makes them unrecognisable. */

import type { Frame } from '../core/capture'
import type { Rgba } from '../core/image'
import { COLS, type Grid, ROWS } from './grid'
import type { Reading } from './rewards'

/** Captures at most, and the wait between them: long enough for the game to
 *  finish drawing a window that is just opening. */
const TRIES = 5
const WAIT_MS = 60
/** Two frames show the same where fewer of the pixels compared differ, by more
 *  than `by` (what glitters on some rewards may move). */
const CHANGED = { share: 0.01, by: 40 }

/** Whether both frames show the same in the grid of rewards. */
export function sameRewards(a: Rgba, b: Rgba, grid: Grid): boolean {
  if (a.width !== b.width || a.height !== b.height) return false
  let changed = 0
  let n = 0
  const right = Math.min(a.width, grid.x + COLS * grid.pitch)
  const bottom = Math.min(a.height, grid.y + ROWS * grid.pitch)
  for (let y = Math.max(0, Math.round(grid.y)); y < bottom; y += 3) {
    for (let x = Math.max(0, Math.round(grid.x)); x < right; x += 3) {
      const o = (y * a.width + x) * 4
      n++
      if ([0, 1, 2].some((k) => Math.abs(a.data[o + k] - b.data[o + k]) > CHANGED.by)) changed++
    }
  }
  return changed < CHANGED.share * n
}

export interface Steady {
  frame: Frame
  read: Reading | null
  tries: number
}

const unknown = (r: Reading) => r.rewards.filter((x) => !x.items.length).length

/** Captures until two frames in a row show the same, or three if something in
 *  them is not recognised; after `TRIES`, the best reading. Null when `grab` gives none. */
export async function steadyReading(
  grab: () => Promise<Frame | null>,
  read: (img: Rgba) => Reading | null | Promise<Reading | null>,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<Steady | null> {
  let last: Steady | null = null
  let best: Steady | null = null
  let same = 0
  for (let tries = 1; tries <= TRIES; tries++) {
    if (tries > 1) await wait(WAIT_MS)
    const frame = await grab()
    if (!frame) break
    if (last?.read && sameRewards(last.frame.img, frame.img, last.read.grid)) {
      // Confirmed. What is unknown can still be a band that is late in both:
      // one more look, but no more, since it can also be a new item.
      best = { ...last, tries }
      if (!unknown(last.read) || ++same === 2) break
      continue
    }
    same = 0
    last = { frame, read: await read(frame.img), tries }
    if (!best?.read || (last.read && unknown(last.read) <= unknown(best.read))) best = last
  }
  return best
}
