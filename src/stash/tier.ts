/**
 * Greater and Perfect currency share their base orb's icon; the game tells
 * them apart with a tier mark in the bottom-right corner of the cell: II for
 * Greater, III for Perfect, drawn like the stack size (white, dark outline).
 */

import type { Box, Rgba } from '../core/image'

/** Pixels at least this bright in every channel can be mark strokes: the
 *  brightness is tried from the top, and the most bars found count. At 1080p a
 *  bar is one px of 219 between two of 120, and a capture that is off by part
 *  of a px spreads it over two of 170; bars of one mark can be spread
 *  differently, so that only some of them show at the top brightness. */
const INKS = [185, 160, 140]
/** Outline pixels are darker than this in every channel. */
const OUTLINE = 80
/** The part of the icon the mark can occupy (fractions of its side, from the top-left). */
const AREA = { x0: 0.55, y0: 0.55, x1: 1.04, y1: 1.02 }

interface Bar {
  x0: number
  x1: number
  y0: number
  y1: number
}

/** Bars of the tier mark in the icon area `at`: 2 (Greater), 3 (Perfect) or 0.
 *  `white` is the brightest value `img` holds (Calibration.white). */
export function tierMarks(img: Rgba, at: Box, white = 255): number {
  return Math.max(...INKS.map((ink) => marksAt(img, at, (ink * white) / 255)))
}

function marksAt(img: Rgba, at: Box, ink: number): number {
  const s = at.w
  const ox = Math.round(at.x + AREA.x0 * s)
  const oy = Math.round(at.y + AREA.y0 * s)
  const W = Math.round((AREA.x1 - AREA.x0) * s)
  const H = Math.round((AREA.y1 - AREA.y0) * s)
  const px = (x: number, y: number): number[] | null => {
    if (x < 0 || y < 0 || x >= img.width || y >= img.height) return null
    const o = (y * img.width + x) * 4
    return [img.data[o], img.data[o + 1], img.data[o + 2]]
  }
  const mask = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = px(ox + x, oy + y)
      if (p && Math.min(p[0], p[1], p[2]) >= ink) mask[y * W + x] = 1
    }
  }

  const bars: Bar[] = []
  const stack: number[] = []
  for (let start = 0; start < W * H; start++) {
    if (mask[start] !== 1) continue
    mask[start] = 2
    stack.push(start)
    const b: Bar = { x0: W, x1: -1, y0: H, y1: -1 }
    let edge = 0
    let dark = 0
    while (stack.length) {
      const p = stack.pop()!
      const x = p % W
      const y = (p - x) / W
      b.x0 = Math.min(b.x0, x)
      b.x1 = Math.max(b.x1, x)
      b.y0 = Math.min(b.y0, y)
      b.y1 = Math.max(b.y1, y)
      // 4-connected, so neighbouring bars stay apart.
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue
        const q = ny * W + nx
        if (mask[q] === 1) {
          mask[q] = 2
          stack.push(q)
        } else if (mask[q] === 0 && dx) {
          // The outline beside a stroke, past its anti-aliased rim.
          const o = px(ox + x + 2 * dx, oy + y)
          edge++
          if (o && Math.max(o[0], o[1], o[2]) < OUTLINE) dark++
        }
      }
    }
    const h = b.y1 - b.y0 + 1
    const w = b.x1 - b.x0 + 1
    // A bar: about a sixth of the cell tall, a few px wide, outlined.
    if (h < 0.1 * s || h > 0.3 * s || w > Math.max(3, 0.08 * s) || w * 2 > h) continue
    if (!edge || dark / edge < 0.3) continue
    bars.push(b)
  }

  // The mark: bars of one height side by side, a small, even gap apart.
  bars.sort((a, b) => a.x0 - b.x0)
  let bestRun = 0
  for (let i = 0; i < bars.length; i++) {
    let run = 1
    for (let j = i + 1; j < bars.length; j++) {
      const prev = bars[j - 1]
      const b = bars[j]
      const sameRow = Math.abs(b.y0 - bars[i].y0) <= 2 && Math.abs(b.y1 - bars[i].y1) <= 2
      if (!sameRow || b.x0 - prev.x1 > 0.1 * s) break
      // In px from centre to centre, where a centre can be half a px off.
      const pitch = (p: Bar, q: Bar) => (q.x0 + q.x1 - p.x0 - p.x1) / 2
      if (j > i + 1 && Math.abs(pitch(prev, b) - pitch(bars[i], bars[i + 1])) > 1.5) break
      run++
    }
    bestRun = Math.max(bestRun, run)
  }
  return bestRun === 2 || bestRun === 3 ? bestRun : 0
}

const TIERS = ['Greater ', 'Perfect '] as const

/** The name without its tier. */
const base = (name: string) => TIERS.reduce((s, t) => (s.startsWith(t) ? s.slice(t.length) : s), name)

/** Whether `names`, which share one icon, are one item in several tiers. */
export const inTiers = (names: string[]) => new Set(names).size > 1 && new Set(names.map(base)).size === 1

/** Of the items sharing one icon, the one the tier mark names: with
 *  `marks` 2 the Greater one, 3 the Perfect one, 0 the base item. All of
 *  `names` when they are not one item in tiers, or that tier is not among them. */
export function byTier(names: string[], marks: number): string[] {
  if (!inTiers(names)) return names
  const b = base(names[0])
  const want = marks === 2 ? `Greater ${b}` : marks === 3 ? `Perfect ${b}` : b
  return names.includes(want) ? [want] : names
}
