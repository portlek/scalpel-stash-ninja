/**
 * The colour shift found last (see tone.ts), kept between presses of the hotkey
 * and between starts of Scalpel. A display keeps its shift, and finding it takes
 * a second or two; checking a known one takes next to nothing. It is only ever
 * tried first: a frame it does not fit is searched as if nothing were known.
 */

import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import type { Curve } from './tone'

/** How many times as bright the capture is, or a curve per channel (frame
 *  value to game value) where that does not describe it. */
export type Shift = { gain: number } | { curve: number[][] }

const STORAGE_KEY = 'shift'
/** Gains this close are the same one, measured again. */
const SAME_GAIN = 0.02

function valid(v: unknown): v is Shift {
  if (typeof v !== 'object' || v === null) return false
  if ('gain' in v) return typeof v.gain === 'number' && v.gain > 0.1 && v.gain < 20
  const byte = (n: unknown) => typeof n === 'number' && n >= 0 && n <= 255
  return 'curve' in v && Array.isArray(v.curve) && v.curve.length === 3 && v.curve.every((c) => Array.isArray(c) && c.length === 256 && c.every(byte))
}

export const curveOf = (s: { curve: number[][] }): Curve => s.curve.map((c) => Uint8Array.from(c)) as Curve
export const curveShift = (curve: Curve): Shift => ({ curve: curve.map((c) => [...c]) })

const same = (a: Shift | null, b: Shift | null) =>
  a && b && 'gain' in a && 'gain' in b ? Math.abs(a.gain / b.gain - 1) <= SAME_GAIN : JSON.stringify(a) === JSON.stringify(b)

export class ShiftMemory {
  private shift: Shift | null = null
  private loaded: Promise<void> | null = null

  constructor(private readonly storage: ScalpelPluginContext['storage']) {}

  async get(): Promise<Shift | null> {
    this.loaded ??= this.storage.get<unknown>(STORAGE_KEY).then(
      (v) => {
        this.shift = valid(v) ? v : null
      },
      () => undefined,
    )
    await this.loaded
    return this.shift
  }

  /** Null: the colours are as the game draws them. */
  async set(shift: Shift | null): Promise<void> {
    await this.get()
    if (same(this.shift, shift)) return
    this.shift = shift
    await this.storage.set(STORAGE_KEY, shift)
  }
}
