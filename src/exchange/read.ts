/** Reads the names on the tiles of the Currency Exchange window. */

import { type Box, crop, resize, type Rgba } from '../core/image'
import type { Ocr } from '../core/ocr'

export interface Tile {
  box: Box
  /** The OCR'd name. */
  text: string
  /** Where the name's last line ends, in frame px: right of it, and below it, is
   *  room for a label. */
  end: { x: number; y: number }
  lines: number
}

/** OCR reads this font best on lines about this tall (px). */
const TARGET_LINE_H = 64

/** The light letters of `img` as black on white. */
function prep(img: Rgba): Uint8Array {
  const n = img.width * img.height
  const light = new Uint8Array(n)
  const hist = new Uint32Array(256)
  for (let i = 0; i < n; i++) {
    const o = i * 4
    light[i] = (img.data[o] + img.data[o + 1] + img.data[o + 2]) / 3
    hist[light[i]]++
  }
  const percentile = (p: number) => {
    let acc = 0
    for (let v = 0; v < 256; v++) if ((acc += hist[v]) >= p * n) return v
    return 255
  }
  const page = percentile(0.6)
  const ink = Math.max(page + 30, percentile(0.985))
  const lo = page + 0.2 * (ink - page)
  return light.map((v) => 255 - 255 * Math.min(1, Math.max(0, (v - lo) / (ink - lo))))
}

/** Top and bottom (exclusive) of each line of text. */
function textLines(gray: Uint8Array, w: number, h: number): [number, number][] {
  const inked = Array.from({ length: h }, (_, y) => {
    let n = 0
    for (let x = 0; x < w; x++) if (gray[y * w + x] < 128) n++
    return n
  })
  const lines: [number, number][] = []
  let start = -1
  for (let y = 0; y <= h; y++) {
    if (y < h && inked[y]) {
      if (start < 0) start = y
    } else if (start >= 0) {
      lines.push([start, y])
      start = -1
    }
  }
  // A tail of one line can touch the next: the rows between hold the least ink.
  return lines
    .flatMap(([a, b]): [number, number][] => {
      if (b - a < 0.62 * h) return [[a, b]]
      let cut = a + Math.round((b - a) * 0.4)
      for (let y = cut; y < a + (b - a) * 0.65; y++) if (inked[y] < inked[cut]) cut = y
      return [[a, cut], [cut, b]]
    })
    .filter(([a, b]) => b - a >= 0.12 * h)
}

/** The name on a tile as one line of text, ready for OCR. Null for a blank one. */
export function nameLine(img: Rgba, box: Box): { line: Rgba; end: Tile['end']; lines: number } | null {
  // The icon is a square at the left; the frame is a few px wide.
  const inset = Math.max(2, Math.round(box.h * 0.06))
  const x0 = Math.round(box.x + box.h * 1.0)
  const at = { x: x0, y: box.y + inset, w: box.x + box.w - inset - x0, h: box.h - 2 * inset }
  const gray = prep(crop(img, at))
  const rows = textLines(gray, at.w, at.h)
  if (!rows.length) return null
  const parts = rows.map(([a, b]) => {
    let left = at.w
    let right = 0
    for (let y = a; y < b; y++) {
      for (let x = 0; x < at.w; x++) {
        if (gray[y * at.w + x] >= 128) continue
        left = Math.min(left, x)
        right = Math.max(right, x + 1)
      }
    }
    return { a, b, left, right }
  })
  // The lines side by side, a word space apart, on white.
  const lineH = Math.max(...parts.map((p) => p.b - p.a))
  const pad = Math.round(lineH * 0.35)
  const space = Math.round(lineH * 0.4)
  const w = parts.reduce((sum, p) => sum + p.right - p.left + space, 2 * pad - space)
  const h = lineH + 2 * pad
  const data = new Uint8ClampedArray(w * h * 4).fill(255)
  let to = pad
  for (const p of parts) {
    for (let y = p.a; y < p.b; y++) {
      for (let x = p.left; x < p.right; x++) data.fill(gray[y * at.w + x], ((pad + y - p.a) * w + to + x - p.left) * 4, ((pad + y - p.a) * w + to + x - p.left) * 4 + 3)
    }
    to += p.right - p.left + space
  }
  const k = Math.min(3, Math.max(1, TARGET_LINE_H / h))
  const last = parts[parts.length - 1]
  return {
    line: resize({ width: w, height: h, data }, Math.round(w * k), Math.round(h * k)),
    end: { x: at.x + last.right, y: at.y + last.b },
    lines: parts.length,
  }
}

/** `got` is told of each tile as soon as it is read. */
export async function readTiles(img: Rgba, boxes: Box[], ocr: Ocr, got?: (tile: Tile, i: number) => void): Promise<Tile[]> {
  const read = async (box: Box): Promise<Tile> => {
    const name = nameLine(img, box)
    if (!name) return { box, text: '', end: { x: box.x + box.h, y: box.y }, lines: 0 }
    return { box, text: (await ocr(name.line)).replace(/\s+/g, ' ').trim(), end: name.end, lines: name.lines }
  }
  return Promise.all(
    boxes.map(async (box, i) => {
      const tile = await read(box)
      got?.(tile, i)
      return tile
    }),
  )
}
