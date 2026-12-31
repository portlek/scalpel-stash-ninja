/** Where the user dragged a window's box to. */

/** The boxes that keep a place of their own: with only the inventory open, the
 *  box starts at another place than beside the stash. */
export const BOXES = ['stash', 'inventory', 'ritual', 'exchange'] as const
export type BoxName = (typeof BOXES)[number]

/** The box's top left corner, as fractions of the game window's width and
 *  height: it holds in another resolution too. */
export interface Spot {
  x: number
  y: number
}

export type Spots = Partial<Record<BoxName, Spot>>

export function validSpots(v: unknown): v is Spots {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false
  const fraction = (n: unknown) => typeof n === 'number' && n >= 0 && n <= 1
  return Object.entries(v).every(([k, s]) => BOXES.includes(k as BoxName) && fraction(s?.x) && fraction(s?.y))
}

interface Size {
  width: number
  height: number
}

/** The place nearest to (`x`, `y`) where a box of `w` x `h` is all in the
 *  window; its top left corner always is. */
export function inside(x: number, y: number, w: number, h: number, { width, height }: Size): { x: number; y: number } {
  return { x: Math.max(0, Math.min(x, width - w)), y: Math.max(0, Math.min(y, height - h)) }
}

type Place = (w: number, h: number) => { x: number; y: number }

/** Puts the box where it was dragged to, or else where `place` does. */
export function placeAt(spot: Spot | undefined, frame: Size, place: Place): Place {
  return spot ? (w, h) => inside(spot.x * frame.width, spot.y * frame.height, w, h, frame) : place
}
