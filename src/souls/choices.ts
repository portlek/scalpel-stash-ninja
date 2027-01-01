/**
 * Finds the three choices of the Well of Souls: lines of greenish letters on a
 * very dark panel, evenly spaced below each other.
 *
 * From Well of Souls for Scalpel by sengokudaikon (MIT, see LICENSE here).
 */

import { crop, resize, type Rgba } from '../core/image'

/** A rectangle by its first and last px. */
export interface Band {
  x0: number
  x1: number
  y0: number
  y1: number
}
/** A line of text. `x`, `y`: its middle; `h`: its height. */
export interface Line extends Band {
  x: number
  y: number
  h: number
}
/** One of the three modifiers to choose from; a long one is wrapped. */
export interface Choice {
  x: number
  y: number
  h: number
  lines: Line[]
}

/** The colours of the game's letters: a choice's, a rare's and a unique's name, and a modifier's in a tooltip. */
export type Ink = 'well' | 'rare' | 'unique' | 'stat'
/** `tail`: the last line of a wrapped choice, which can be a single short word. */
type Kind = Ink | 'tail'

function letter(kind: Ink, r: number, g: number, b: number) {
  if (kind === 'unique') return r > 165 && g > 77 && g < r * 0.88 && g > r * 0.45 && b < g * 0.63
  // The gold of a rare's name is (255, 255, 119) in one capture and (254, 224, 85) in another.
  if (kind === 'rare') return r >= 130 && g >= 115 && g > r * 0.85 && g < r + 18 && b < g * 0.76 && b > g * 0.3
  // The blue of modifiers, white, and the grey (127) of the item's class.
  if (kind === 'stat') return b > 105 && r > b * 0.46 && g > b * 0.46 && r < b * 1.14 && g < b * 1.15
  return g >= 86 && r >= g * 0.88 && r <= g * 1.08 && b < g * 0.9 && b > g * 0.5
}

// Group runs of letters into lines. The Well moves when inventory opens.
export function bands({ width, height, data }: Rgba, box: Band, kind: Kind, pitch = 0) {
  const ink = kind === 'tail' ? 'well' : kind
  const found: Band[] = []
  const scale = Math.max(1, height / 1080)
  const title = { gap: 0.21 * pitch, minWidth: 0.24 * pitch, minHits: 2, maxHeight: 0.25 * pitch }
  const { gap, minWidth, minHits, maxHeight } = {
    // In a narrow panel crop the frame height understates the font size.
    well: { gap: (width < height * 1.2 ? 24 : 21) * scale, minWidth: 40 * scale, minHits: 10, maxHeight: 46 * scale },
    tail: { gap: 21 * scale, minWidth: 5 * scale, minHits: 2, maxHeight: 46 * scale },
    rare: title,
    unique: title,
    stat: { gap: 0.21 * pitch, minWidth: 0.044 * pitch, minHits: 2, maxHeight: 0.25 * pitch },
  }[kind]
  for (let y = box.y0; y <= box.y1; y++) {
    let start = -1,
      last = -100,
      hits = 0
    const finish = () => {
      if (last - start < minWidth || hits < minHits) return
      for (let i = found.length - 1; i >= 0; i--) {
        const a = found[i]
        if (y - a.y0 > maxHeight) break
        if (y - a.y1 <= 2 && Math.min(a.x1, last) > Math.max(a.x0, start)) {
          a.x0 = Math.min(a.x0, start)
          a.x1 = Math.max(a.x1, last)
          a.y1 = y
          return
        }
      }
      found.push({ x0: start, x1: last, y0: y, y1: y })
    }
    for (let x = box.x0; x <= box.x1; x++) {
      const pos = (y * width + x) * 4,
        g = data[pos + 1]
      if (g < 72) continue
      const r = data[pos],
        b = data[pos + 2]
      if (letter(ink, r, g, b)) {
        if (x > last + gap) {
          finish()
          start = x
          hits = 0
        }
        last = x
        hits++
      }
    }
    finish()
  }
  return found
    .map((b) => ({ ...b, x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, h: b.y1 - b.y0 + 1 }))
    .filter((b) =>
      ink === 'well'
        ? b.h >= 6 && b.h <= 36 * scale && b.x1 - b.x0 + 1 >= (kind === 'tail' ? 0.8 : 6) * b.h
        : b.h > pitch * 0.066 && b.h < pitch * 0.235,
    )
}

// Reward plates and exchange icons can form exactly the same pattern. The
// Well has bright letters on a very dark, nearly neutral background.
function onPanel({ width, height, data }: Rgba, line: Line, wrapped: boolean) {
  let n = 0,
    dark = 0,
    neutral = 0,
    bright = 0
  const pad = Math.round(line.h * 0.45)
  for (let y = Math.max(0, line.y0 - pad); y < Math.min(height, line.y1 + pad); y++) {
    for (let x = line.x0; x <= line.x1; x += 2) {
      const pos = (y * width + x) * 4,
        r = data[pos],
        g = data[pos + 1],
        b = data[pos + 2]
      n++
      if (Math.max(r, g, b) < 58) dark++
      if (Math.max(r, g, b) - Math.min(r, g, b) < 10) neutral++
      if (g > 110) bright++
    }
  }
  return dark >= n * (wrapped ? 0.32 : 0.48) && neutral >= n * 0.4 && bright >= n * 0.05
}

/** All lines that look like a choice, the wrapped ones together; null when there
 *  are far too many of them. */
export function choiceLines(img: Rgba): Choice[] | null {
  const choices: Choice[] = []
  const whole = { x0: 0, y0: 0, x1: img.width - 1, y1: img.height - 1 }
  for (const line of bands(img, whole, 'well')) {
    // The short final line of a wrapped choice can sit on a lighter part of the panel.
    const prev = choices.find((p) => {
      const gap = (line.y - p.lines.at(-1)!.y) / line.h
      return Math.abs(p.x - line.x) < line.h && gap > 1 && gap < 2.65 && Math.abs(p.h - line.h) < line.h * 0.45
    })
    if (!onPanel(img, line, !!prev)) continue
    if (prev) {
      prev.lines.push(line)
      prev.y = (prev.lines[0].y + line.y) / 2
    } else choices.push({ x: line.x, y: line.y, h: line.h, lines: [line] })
    if (choices.length > 80) return null
  }
  // A last line of a word or so is too short to be looked for everywhere. Left
  // out, its choice would seem to be higher up than it is.
  for (const c of choices) {
    const last = c.lines.at(-1)!
    const reach = Math.round(c.h * 4)
    const box = { x0: Math.max(0, Math.round(c.x) - reach), x1: Math.min(img.width - 1, Math.round(c.x) + reach), y0: last.y1 + 2, y1: Math.min(img.height - 1, Math.round(last.y + last.h * 3)) }
    const tail = bands(img, box, 'tail').find((line) => {
      const gap = (line.y - last.y) / last.h
      return Math.abs(c.x - line.x) < line.h && gap > 1 && gap < 2.65 && Math.abs(c.h - line.h) < line.h * 0.45 && line.x0 > box.x0 && line.x1 < box.x1
    })
    if (!tail || !onPanel(img, tail, true)) continue
    c.lines.push(tail)
    c.y = (c.lines[0].y + tail.y) / 2
  }
  return choices
}

/** The three choices. When more than three lines are spaced like them it is not
 *  known which they are, unless `topmost` says so. */
export function locate(img: Rgba, topmost = false): Choice[] | null {
  const choices = choiceLines(img)
  if (!choices) return null
  let result: Choice[] | null = null
  for (const a of choices)
    for (const b of choices) {
      const pitch = b.y - a.y
      if (Math.abs(a.x - b.x) > a.h * 0.8 || pitch < a.h * 3.1 || pitch > a.h * 8.5) continue
      for (const c of choices) {
        if (Math.abs(a.x - c.x) > a.h * 0.8 || Math.abs(c.y - b.y - pitch) > pitch * 0.28) continue
        const group = [a, b, c]
        if (group.some((o) => o.lines.length > 3 || Math.abs(o.h - a.h) >= a.h * 0.6)) continue
        if (topmost) return group
        if (result) return null
        result = group
      }
    }
  return result
}

/** The channel in which each kind of letters stands out most from what is behind them. */
const CHANNEL: Record<Ink, number> = { well: 1, rare: 1, unique: 0, stat: 2 }

/** A line as dark letters on white, `height` px tall, for OCR. The letters keep
 *  their soft edges: the small decimals and % signs need them. A tooltip's rows
 *  are close to each other, so what is above and below is left out. */
export function lineImage(img: Rgba, line: Line, kind: Ink = 'well', height = 64): Rgba {
  const pad = Math.round(line.h * 0.65)
  const x = Math.max(0, line.x0 - pad)
  const y = Math.max(0, line.y0 - pad)
  const part = crop(img, { x, y, w: Math.min(img.width, line.x1 + pad + 1) - x, h: Math.min(img.height, line.y1 + pad + 1) - y })
  for (let o = 0; o < part.data.length; o += 4) {
    const row = y + Math.floor(o / 4 / part.width)
    const inside = kind === 'well' || (row >= line.y0 - 1 && row <= line.y1 + 1)
    const v = inside ? 255 - (part.data[o + CHANNEL[kind]] - 36) * (kind === 'well' ? 1.85 : 1.3) : 255
    part.data.fill(Math.max(0, Math.min(255, v)), o, o + 3)
  }
  return resize(part, Math.round((part.width * height) / part.height), height)
}
