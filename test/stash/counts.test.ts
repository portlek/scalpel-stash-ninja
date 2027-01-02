/**
 * Stack sizes in a window 1047 px tall, where a digit's strokes are one or two
 * px wide: the currency, essence and soul core tabs and the inventory of a
 * user's screenshots (with prices drawn over the icons' lower part). The OCR
 * engine asked before read 851 Divine Orbs as 551, and where the capture was
 * scaled by a px, as a stream of an odd width is, every stack counted as one.
 * With a larger font set in the game, 20 was read as 21 and 9 as 1.
 */
import { describe, expect, it } from 'vitest'
import { fitFont, readCountByTemplates } from '../../src/core/count'
import type { Box, Rgba } from '../../src/core/image'
import { digitTemplates } from '../../src/data'
import { gridRect } from '../../src/stash/inventory'
import { asSharp, picture } from '../support'

const W = 2079
const H = 1047

/** A row of slots: its top, their left edges, and what each shows (0: empty). */
type Row = [y: number, xs: number[], counts: number[]]
const C = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => 69.5 + 65.3 * i)
const from = (col: number) => C.map((x) => x + 65.3 * col)
const E = [45, 97, 149, 204, 275, 327, 393, 445, 498, 553]
const ORBS = [37, 96, 154]

const TABS: { file: string; size: number; rows: Row[]; inventory: number[][] }[] = [
  {
    file: 'currency-priced',
    size: 51,
    rows: [
      [184, [...ORBS, 233, 298, 363, 442, 501, 559], [411, 0, 47, 1394, 988, 51, 460, 48, 4]],
      [249, [...ORBS, 233, 298, 363, 559], [275, 0, 69, 3, 2, 851, 193]],
      [315, ORBS, [833, 172, 18]],
      [334, [559], [272]],
      [380, ORBS, [353, 83, 7]],
      [399, [494, 559], [129, 210]],
      [445, ORBS, [351, 52, 2]],
      [484, [559], [130]],
      [569, [200, 331, 396], [3, 2, 8]],
      [641, [122, 181, 239, 298, 357, 416, 475], [8, 20, 30, 26, 23, 13, 8]],
      [700, [122, 181, 298, 357, 416, 475], [19, 12, 8, 14, 3, 3]],
    ],
    inventory: [[32, 22, 20, 20, 20, 11], [40, 40, 26, 20, 20, 20]],
  },
  {
    file: 'soul-cores-priced',
    size: 50,
    rows: [
      [240, C, [14, 16, 12, 3, 8, 9, 6, 8]],
      [305, C, [5, 9, 7, 5, 3, 5, 1, 11]],
      [390, C, [18, 12, 8, 5, 12, 2, 0, 6]],
      [456, from(0.5), [1, 6, 3, 8, 9, 7, 9]],
      [541, from(0.5), [6, 0, 0, 2, 0, 1, 0]],
      [606, from(1), [0, 4, 1, 1, 1, 6]],
      [691, from(2), [0, 1, 2, 3]],
    ],
    inventory: [[32, 22, 20, 20, 20, 11], [6, 40, 26, 20, 20, 20]],
  },
  {
    // The same tab with a larger font; the mouse is on two of the slots.
    file: 'soul-cores-larger-font',
    size: 50,
    rows: [
      [240, C, [14, 16, 12, 3, 0, 0, 6, 8]],
      [305, C, [5, 9, 7, 5, 3, 5, 1, 11]],
      [390, C, [18, 12, 8, 5, 12, 2, 0, 6]],
      [456, from(0.5), [1, 6, 3, 8, 9, 7, 9]],
      [541, from(0.5), [6, 0, 0, 2, 0, 1, 0]],
      [606, from(1), [0, 4, 1, 1, 1, 6]],
      [691, from(2), [0, 1, 2, 3]],
    ],
    inventory: [[32, 22, 20, 20, 20, 11], [40, 40, 26, 20, 20, 20]],
  },
  {
    file: 'essences-priced',
    size: 45,
    rows: [
      [3, 1, 48, 18, 0, 0, 1, 1, 24, 7],
      [2, 0, 55, 22, 0, 0, 1, 3, 33, 15],
      [6, 1, 121, 38, 0, 0, 1, 2, 43, 9],
      [0, 4, 33, 14, 0, 0, 0, 2, 19, 10],
      [1, 0, 34, 14, 0, 0, 0, 1, 19, 2],
      [0, 1, 39, 11, 0, 0, 0, 2, 23, 8],
      [1, 0, 43, 14, 4, 3, 0, 0, 45, 7],
      [1, 2, 36, 13, 5, 5, 0, 2, 25, 23],
      [3, 1, 34, 15, 9, 4, 1, 0, 8, 7],
      [0, 0, 9, 9],
    ].map((counts, i): Row => [176 + 58.9 * i, E, counts]),
    inventory: [[32, 22, 20, 20, 20, 11], [40, 40, 26, 20, 20, 20]],
  },
]

const grid = gridRect(W, H)
const pitch = grid.w / 12
const square = (x: number, y: number, size: number): Box => ({ x: Math.round(x), y: Math.round(y), w: size, h: size })

/** `img` as a capture stretched by a px each way shows it. */
async function stretched(img: Rgba): Promise<Rgba> {
  const size = { width: W + 1, height: H + 1 }
  const data = await asSharp(img).resize({ ...size, kernel: 'linear' as never, fit: 'fill' }).raw().toBuffer()
  const back = await asSharp({ ...size, data: new Uint8ClampedArray(data) }).extract({ left: 0, top: 0, width: W, height: H }).raw().toBuffer()
  return { width: W, height: H, data: new Uint8ClampedArray(back) }
}

/** `img` half a px to the left. */
async function halfway(img: Rgba): Promise<Rgba> {
  const data = img.data.slice()
  for (let o = 0; o < data.length - 4; o++) data[o] = (img.data[o] + img.data[o + 4]) / 2
  return { ...img, data }
}

describe.each(TABS)('stack sizes at 1047p: $file', ({ file, size, rows, inventory }) => {
  // The stash and the inventory can draw them at sizes of their own.
  const panels = [
    rows.flatMap(([y, xs, counts]) => counts.flatMap((n, i) => (n ? [{ n, box: square(xs[i], y, size) }] : []))),
    inventory.flatMap((counts, r) => counts.map((n, i) => ({ n, box: square(grid.x + i * pitch, grid.y + (3 + r) * pitch, Math.round(pitch)) }))),
  ]
  it.each([
    ['as they are', async (img: Rgba) => img],
    ['in a capture stretched by a px', stretched],
    ['in a capture half a px off', halfway],
  ])('are read %s', async (_, change) => {
    const img = await change(await picture(`1047p/${file}.webp`))
    for (const want of panels) {
      const reader = fitFont(img, want.map(({ box }) => box), digitTemplates(H))
      const off = want.map(({ n, box }) => [n, readCountByTemplates(img, box, reader).count]).filter(([n, got]) => n !== got)
      // Half a px off, one of the larger ones in each is read without its second digit.
      expect(off.length, JSON.stringify(off)).toBeLessThanOrEqual(file === 'soul-cores-larger-font' && change === halfway ? 1 : 0)
    }
  }, 30_000)
})
