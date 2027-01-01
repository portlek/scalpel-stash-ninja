/**
 * The sections of a special tab have their own rows and columns. A cell whose
 * icon splits its navy is placed by those of its own section: a user's Perfect
 * Exalted Orb and Perfect Chaos Orb in a window 1047 px tall were placed by the
 * columns of the section below, and not recognised.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import type { Box, Rgba } from '../../src/core/image'
import { priceBook } from '../../src/core/prices'
import { digitTemplates, stashIcons } from '../../src/data'
import { analyze, type Analysis, locate } from '../../src/stash/analyze'
import { findItems } from '../../src/stash/detect'
import { accepted } from '../../src/stash/identify'
import { asSharp, prices, stashFrame } from '../support'

const SIZE = 51

/** A frame 1047 px tall with flat navy `areas`. */
function frame(areas: Box[]): Rgba {
  const img = { width: 2079, height: 1047, data: new Uint8ClampedArray(2079 * 1047 * 4) }
  for (const a of areas) {
    for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) img.data.set([2, 2, 24, 255], (y * img.width + x) * 4)
  }
  return img
}

describe('a cell in pieces', () => {
  // The user's currency tab: the orbs, a section beside them and one below.
  const cell = (x: number, y: number): Box => ({ x, y, w: SIZE, h: SIZE })
  const orbs = [184, 249, 315, 380, 445].flatMap((y) => [cell(37, y), cell(96, y)])
  const perfect = [184, 249, 315].map((y) => cell(154, y))
  const beside = [429, 494, 559].map((x) => cell(x, 334))
  const below = [122, 181, 239, 298].flatMap((x) => [cell(x, 641), cell(x, 700)])
  const at = (pieces: Box[], whole = perfect) =>
    findItems(frame([...orbs, ...whole, ...beside, ...below, ...pieces])).items.filter((b) => b.y > 320 && b.y < 500 && b.x > 100 && b.x < 400)

  it('is not placed by the section below or beside', () => {
    // The corner above the icon, which the cell (181, 334) could hold.
    const exalted = { x: 183, y: 380, w: 22, h: 13 }
    // The corner below the icon, which the column 122 could hold.
    const chaos = { x: 154, y: 470, w: 20, h: 26 }
    const boxes = at([exalted, chaos])
    expect(boxes.length).toBe(2)
    for (const [i, y] of [380, 445].entries()) {
      expect(Math.abs(boxes[i].x - 154)).toBeLessThanOrEqual(2)
      expect(Math.abs(boxes[i].y - y)).toBeLessThanOrEqual(2)
    }
  })

  it('is placed beside its row when none in its column is whole', () => {
    const [b, ...more] = at([{ x: 183, y: 380, w: 22, h: 13 }], [])
    expect(more).toEqual([])
    expect(Math.abs(b.x - 154)).toBeLessThanOrEqual(3)
    expect(b.y).toBe(380)
  })
})

describe('the currency tab at 1080p', () => {
  const icons = stashIcons()
  const book = priceBook(prices('prices.json'), 2)
  const read = (img: Rgba) => analyze(img, locate(img), icons, book, 255, digitTemplates(img.height))

  let full: Rgba
  let want: Analysis
  beforeAll(async () => {
    full = await stashFrame('currency-tab-live-2')
    want = await read(full)
  })

  it.each([1047, 1057, 1080])('is read as at 1440p in a window %i px tall', async (height) => {
    const k = height / full.height
    const width = Math.round(full.width * k)
    const data = await asSharp(full).resize({ width, height, kernel: 'mitchell', fit: 'fill' }).raw().toBuffer()
    const { items } = await read({ width, height, data: new Uint8ClampedArray(data) })
    const names = (a: Analysis['items']) => a.map((i) => i.names.join(' / ')).sort()
    expect(names(items)).toEqual(names(want.items))
  }, 30_000)
})

describe('an icon under a wide stack size', () => {
  it('is accepted far off only when no other icon comes near', () => {
    expect(accepted(34.5, 59.4, 2.31)).toBe(true) // that user's 975 Vaal Orbs
    expect(accepted(31.7, 44.7, 1.54)).toBe(false) // an essence no icon is for
    expect(accepted(40, 80, 3)).toBe(false)
  })
})
