/** Where a window's box is: at a free place, or mounted on an edge, as
 *  Scalpel's own windows are. */

/** The boxes that keep a place of their own: with only the inventory open, the
 *  box starts at another place than beside the stash. */
export const BOXES = ['stash', 'inventory', 'ritual', 'exchange', 'souls'] as const
export type BoxName = (typeof BOXES)[number]

/** The edges a box can be mounted on: those of the game window, the outer ones
 *  of the window it is about, and the inventory panel's. */
export const EDGES = ['left', 'right', 'before', 'after', 'inventory'] as const
export type Edge = (typeof EDGES)[number]

/** An edge at `x` (frame px), and the side of the box that lies on it. */
export interface Home {
  edge: Edge
  x: number
  side: 'left' | 'right'
  /** The top of the box at which its rows are beside what they are about. */
  y?: number
}

/** Where the user dragged a box to, as fractions of the game window's width and
 *  height, so that it holds in another resolution. One that was mounted keeps
 *  its edge: it stays flush there when the list gets wider. */
export type Spot = { x: number; y: number } | { edge: Edge; y: number }

export type Spots = Partial<Record<BoxName, Spot>>

export function validSpots(v: unknown): v is Spots {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false
  const fraction = (n: unknown) => typeof n === 'number' && n >= 0 && n <= 1
  return Object.entries(v).every(([k, s]) => BOXES.includes(k as BoxName) && fraction(s?.y) && (EDGES.includes(s?.edge) || fraction(s?.x)))
}

interface Size {
  width: number
  height: number
}

/** The game's two interfaces. With a mouse its panels are at the window's edges,
 *  with a controller they are beside the middle of the window. */
export type Ui = 'mouse' | 'controller'

/** The stash's and the inventory's width as a fraction of the height, measured at 1440p. */
const PANEL = 887 / 1440
/** With a controller: how far the stash's right edge is left of the window's
 *  middle, and the inventory's left edge right of it. */
const CONTROLLER = { stash: 80 / 1440, inventory: 232 / 1440 }

export const stashEdge = (f: Size, ui: Ui = 'mouse'): Home => ({ edge: 'after', x: ui === 'mouse' ? PANEL * f.height : f.width / 2 - CONTROLLER.stash * f.height, side: 'left' })
export const inventoryEdge = (f: Size, ui: Ui = 'mouse'): Home => ({
  edge: 'inventory',
  x: ui === 'mouse' ? f.width - PANEL * f.height : f.width / 2 + CONTROLLER.inventory * f.height,
  side: 'right',
})
export const windowEdges = (f: Size): Home[] => [
  { edge: 'left', x: 0, side: 'left' },
  { edge: 'right', x: f.width, side: 'right' },
]

/** The place nearest to (`x`, `y`) where a box of `w` x `h` is all in the
 *  window; its top left corner always is. */
export function inside(x: number, y: number, w: number, h: number, { width, height }: Size): { x: number; y: number } {
  return { x: Math.max(0, Math.min(x, width - w)), y: Math.max(0, Math.min(y, height - h)) }
}

/** The box's x when mounted on `home`. */
export const mountedX = (home: Home, w: number) => Math.round(home.side === 'left' ? home.x : home.x - w)

const fits = (home: Home, w: number, frame: Size) => mountedX(home, w) >= 0 && mountedX(home, w) + w <= Math.round(frame.width)

/** The edge a box of `w` px at `x` is mounted on when it is let go: the nearest
 *  within `range` px on which there is room for it. */
export function homeNear(homes: readonly Home[], x: number, w: number, frame: Size, range: number): Home | null {
  const off = (home: Home) => Math.abs(mountedX(home, w) - x)
  return homes.filter((home) => fits(home, w, frame) && off(home) < range).sort((a, b) => off(a) - off(b))[0] ?? null
}

/** So near (a fraction of the height) a mounted box goes to where it is level. */
const LEVEL = 0.04

/** The top of a box that is mounted on `home` at `y`. */
export const levelOn = (home: Home, y: number, { height }: Size) => (home.y !== undefined && Math.abs(home.y - y) < LEVEL * height ? home.y : y)

/** Where a box is drawn. `on`: the edge it is mounted on. */
export interface Placed {
  x: number
  y: number
  on?: Home
}

export type Place = (w: number, h: number) => Placed

/** Mounted on `home` where there is room for that, else as `otherwise` says. */
export function mount(home: Home, w: number, y: number, frame: Size, otherwise: () => number): Placed {
  return fits(home, w, frame) ? { x: mountedX(home, w), y, on: home } : { x: otherwise(), y }
}

/** Puts the box where it was dragged to, or else where `place` does. */
export function placeAt(spot: Spot | undefined, homes: readonly Home[], frame: Size, place: Place): Place {
  if (!spot) return place
  return (w, h) => {
    const y = spot.y * frame.height
    if ('x' in spot) return inside(spot.x * frame.width, y, w, h, frame)
    const home = homes.find((o) => o.edge === spot.edge)
    if (!home) return place(w, h)
    const at = inside(mountedX(home, w), levelOn(home, y, frame), w, h, frame)
    return fits(home, w, frame) ? { ...at, on: home } : at
  }
}
