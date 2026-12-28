/** Picks a whole frame: a capture can land while the game is still drawing. */

import type { Rgba } from '../core/image'
import { findList, findRows, type List, type Row } from './rows'

export interface SteadyFrame {
  img: Rgba
  /** The reward rows on it and their tone gain (findList). */
  rows: Row[]
  gain: number
  /** How many frames were looked at. */
  frames: number
}

const MAX_FRAMES = 6

function sameRows(a: Row[], b: Row[]): boolean {
  const near = (p: number, q: number) => Math.abs(p - q) <= 3
  return a.length === b.length && a.every((r, i) => near(r.y0, b[i].y0) && near(r.y1, b[i].y1) && near(r.textX0, b[i].textX0))
}

/** The first frame whose rows the next one shows too (`list` are those of `first`). About one frame in fifty
 *  is caught half drawn, with the game world where part of the list should be:
 *  the rows there would get no price. When no two frames in a row agree, the
 *  one with the most rows. `next` gives null when no more frames come. */
export async function steadyFrame(first: Rgba, next: () => Promise<Rgba | null>, list: List = findList(first)): Promise<SteadyFrame> {
  let best = { img: first, ...list }
  let last = findRows(first, best.gain)
  let most = last.length
  let frames = 1
  while (frames < MAX_FRAMES) {
    const img = await next()
    if (!img) break
    frames++
    const rows = findRows(img, best.gain)
    const same = sameRows(rows, last)
    last = rows
    if (rows.length > most) {
      most = rows.length
      best = { img, ...findList(img) }
      // Its own gain may differ: the next frame is compared at that one.
      last = findRows(img, best.gain)
      most = last.length
      continue
    }
    if (same && rows.length === most) break
  }
  return { ...best, frames }
}
