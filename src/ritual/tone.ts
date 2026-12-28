/**
 * Reads the Ritual window whatever the capture did to its colours (HDR, a
 * dark picture): the shift is undone first, by the gain that recognises the
 * most rewards.
 */

import type { TemplateReader } from '../core/digits'
import type { Rgba } from '../core/image'
import { coarse } from '../core/signature'
import { applyCurve, CLIPPED, gainCandidates, throughGain, undoGain } from '../core/tone'
import { cellBox, COLS, findGrid, ROWS } from './grid'
import type { IconGroup } from './identify'
import { finish, type Reading, type Steps, rewardSteps } from './rewards'

interface Shift {
  /** What undoes it; null for the frame as it is. */
  curve: Uint8Array | null
  icons: IconGroup[]
  gain: number
  /** For the log. */
  note: string
}

/** A reading that recognises this share of the filled cells ends the search. */
const TRUSTED = 0.9
/** Searches for each press of the hotkey: a first frame can be half drawn, but
 *  a window full of rares stays unrecognised however often it is searched. */
const SEARCHES = 2

const known = (r: Reading | null) => r?.rewards.filter((x) => x.items.length).length ?? 0

/** By cells: what is not recognised and touches counts as a single reward. */
function trusted(r: Reading | null): boolean {
  let all = 0
  let named = 0
  for (const { w, h, items } of r?.rewards ?? []) {
    all += w * h
    if (items.length) named += w * h
  }
  return named > 0 && named >= TRUSTED * all
}

/** The frame with `gain` undone, and the icons as they look in it: what it
 *  clipped is lost in both. */
function undone(icons: IconGroup[], gain: number): Shift {
  const back = undoGain(gain)
  const seen = throughGain(gain).map((v) => back[v])
  return {
    curve: back,
    gain,
    icons: icons.map((g) => ({ ...g, sig: coarse(g.fine, seen) })),
    note: `${gain.toFixed(2)} times as bright`,
  }
}

export class RitualReader {
  /** What worked last: a display's shift stays the same. */
  private last: Shift
  private searches = 0
  private found = false

  constructor(private readonly icons: IconGroup[]) {
    this.last = { curve: null, gain: 1, icons, note: '' }
  }

  /** To be called for each press of the hotkey. `gain`: the one found before,
   *  in any window. */
  start(gain?: number): void {
    this.searches = 0
    if (gain && gain !== this.last.gain) this.last = undone(this.icons, gain)
  }

  /** The gain of the last reading, 1 for the game's own colours; undefined when
   *  too little was recognised to be sure. */
  get gain(): number | undefined {
    return this.found ? this.last.gain : undefined
  }

  /** What was undone in the last reading, for the log. */
  get note(): string {
    return this.last.note
  }

  read(img: Rgba, digits: TemplateReader): Reading | null {
    return finish(this.steps(img, digits))
  }

  *steps(img: Rgba, digits: TemplateReader): Steps {
    const grid = findGrid(img)
    if (!grid) return null
    let best = { shift: this.last, read: yield* this.readWith(img, this.last, digits) }
    const sure = () => trusted(best.read)
    this.found = sure()
    if (this.found || this.searches >= SEARCHES) return best.read
    this.searches++
    const { icons } = this
    const others = function* (last: Shift): Generator<Shift> {
      if (last.curve) yield { curve: null, gain: 1, icons, note: '' }
      for (const gain of gainCandidates(img, cellBox(grid, 0, 0, COLS, ROWS), false)) yield undone(icons, gain)
    }
    for (const shift of others(this.last)) {
      // The game's own colours are tried whatever was found.
      if (shift.curve && sure()) break
      const read = yield* this.readWith(img, shift, digits)
      if (known(read) > known(best.read)) best = { shift, read }
    }
    this.last = best.shift
    this.found = sure()
    return best.read
  }

  private readWith(img: Rgba, { curve, icons }: Shift, digits: TemplateReader): Steps {
    if (!curve) return rewardSteps(img, icons, digits)
    return rewardSteps(applyCurve(img, [curve, curve, curve]), icons, digits, { clip: curve[CLIPPED - 1], white: curve[255] })
  }
}
