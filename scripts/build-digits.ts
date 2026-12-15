/**
 * Builds src/data/digits.json: templates of the stack size digits, from the
 * screenshots in testdata/. Run with `npm run digits` (vitest runs it, for
 * the TypeScript imports of src/). Re-run when screenshots are added.
 *
 * Each item cell's digit shapes are found as the plugin finds them, and read
 * with tesseract; a reading with as many digits as shapes labels them
 * (CORRECTIONS overrides the ones tesseract gets wrong). The labelled crops
 * are averaged per digit into a template: per pixel, how much it is stroke,
 * and how much outline in a 2 px ring around the stroke.
 *
 * The plugin's own captures (files with "live" in their name) draw the digits
 * smaller and thinner than screenshots at the same resolution: each gives its
 * own set of templates. HDR captures are left out (their bold, clipped digits
 * are what the templates are checked against).
 *
 * Last, every crop is read back with the templates: a crop read as another
 * digit than its label is listed, to check by eye.
 */

import { readdirSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { createWorker } from 'tesseract.js'
import { it } from 'vitest'
import { calibrate } from '../src/calibrate'
import { digitImage, digitShapes, MARGINS, parseCount } from '../src/count'
import iconFile from '../src/data/icons.json'
import { DigitReader, type DigitTemplate, type TemplateSet } from '../src/digits/read'
import { type IconFile, identify, loadIcons } from '../src/identify'
import { DIGIT_PARAMS, readerPool, tesseractReader } from '../src/ocr'
import type { Rgba } from '../src/signature'

/** Stack sizes tesseract misreads, by screenshot and cell. */
const CORRECTIONS: Record<string, number> = {
  'currency-tab-live:608,252': 36,
}
/** Height of the frames the screenshots are crops of (from the top-left). */
const HEIGHT = 1440
const WIDTH = 2560
/** Pixels kept around each digit's shape in a crop, and the outline ring. */
const PAD = 3
const RING = 2

interface Crop {
  shot: string
  cell: string
  digit: number
  /** Crop size: the shape plus PAD on every side. */
  w: number
  h: number
  /** Stroke-ness and outline-ness per pixel (0-1). */
  ink: number[]
  dark: number[]
  /** Where the shape is, to read it back. */
  img: Rgba
  rect: { x: number; y: number; w: number; h: number }
  white: number
}

const clamp = (v: number) => Math.max(0, Math.min(1, v))
const live = (shot: string) => shot.includes('live')

async function load(name: string): Promise<Rgba> {
  const { data, info } = await sharp(`testdata/${name}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const out = new Uint8ClampedArray(WIDTH * HEIGHT * 4)
  for (let y = 0; y < info.height; y++) out.set(data.subarray(y * info.width * 4, (y + 1) * info.width * 4), y * WIDTH * 4)
  return { width: WIDTH, height: HEIGHT, data: out }
}

/** The averaged template of `crops` (one digit, one group), cropped to the
 *  shape plus the ring. Crops of another size than the most common one (a
 *  shape joined to its neighbour or the icon) are left out. */
function average(digit: number, crops: Crop[]): DigitTemplate {
  const sizes = new Map<string, number>()
  for (const c of crops) sizes.set(`${c.w}x${c.h}`, (sizes.get(`${c.w}x${c.h}`) ?? 0) + 1)
  const [w, h] = [...sizes].sort((a, b) => b[1] - a[1])[0][0].split('x').map(Number)
  const used = crops.filter((c) => c.w === w && c.h === h)
  const ink = new Array(w * h).fill(0)
  const dark = new Array(w * h).fill(0)
  for (const c of used) {
    for (let i = 0; i < w * h; i++) {
      ink[i] += c.ink[i] / used.length
      dark[i] += c.dark[i] / used.length
    }
  }
  // The shape is the crop less its pad: ink past it is a neighbour's or the
  // icon's. Outline counts only near the stroke: past it lies the icon.
  const own = (x: number, y: number) => x >= PAD && y >= PAD && x < w - PAD && y < h - PAD
  const isInk = (x: number, y: number) => own(x, y) && ink[y * w + x] >= 0.5
  const out = { digit, w: w - 2 * (PAD - RING), h: h - 2 * (PAD - RING), ink: [] as number[], ring: [] as number[] }
  for (let y = PAD - RING; y < h - PAD + RING; y++) {
    for (let x = PAD - RING; x < w - PAD + RING; x++) {
      const i = own(x, y) ? ink[y * w + x] : 0
      let near = false
      for (let dy = -RING; dy <= RING && !near; dy++) for (let dx = -RING; dx <= RING && !near; dx++) near = isInk(x + dx, y + dy)
      out.ink.push(+(i >= 0.5 ? i : i / 2).toFixed(3))
      out.ring.push(+(near && i < 0.5 ? dark[y * w + x] : 0).toFixed(3))
    }
  }
  return out
}

it('builds src/data/digits.json', async () => {
  const icons = loadIcons(iconFile as IconFile)
  const workers = await Promise.all(
    [0, 1, 2, 3].map(async () => {
      const w = await createWorker('eng', 1, { cachePath: 'node_modules/.cache/tesseract' })
      await w.setParameters(DIGIT_PARAMS as never)
      return w
    }),
  )
  const encode = (img: Rgba) =>
    sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength), { raw: { width: img.width, height: img.height, channels: 4 } })
      .png()
      .toBuffer()
  const read = readerPool(workers.map((w) => tesseractReader(w, encode)))

  const shots = readdirSync('testdata')
    .filter((f) => f.endsWith('.png') && !f.includes('hdr'))
    .map((f) => f.slice(0, -4))
  const crops: Crop[] = []
  for (const shot of shots) {
    const cal = calibrate(await load(shot), icons)
    const img = cal.img
    const cells = cal.cells.items.filter((b) => identify(img, b, cal.cells.cell, cal.icons).group)
    await Promise.all(
      cells.map(async (box) => {
        const found = digitShapes(img, box, cal.white)
        if (!found.glyphs.length) return
        const key = `${shot}:${box.x},${box.y}`
        const value = CORRECTIONS[key] ?? parseCount(await read(digitImage(img, box, MARGINS[0], found)!))
        if (value === null || String(value).length !== found.glyphs.length) return
        String(value)
          .split('')
          .forEach((ch, i) => {
            const g = found.glyphs[i]
            const rect = { x: box.x + g.x0, y: box.y + g.y0, w: g.x1 - g.x0 + 1, h: g.y1 - g.y0 + 1 }
            const w = rect.w + 2 * PAD
            const h = rect.h + 2 * PAD
            const ink: number[] = []
            const dark: number[] = []
            for (let y = rect.y - PAD; y < rect.y - PAD + h; y++) {
              for (let x = rect.x - PAD; x < rect.x - PAD + w; x++) {
                const o = (y * img.width + x) * 4
                const mn = Math.min(img.data[o], img.data[o + 1], img.data[o + 2])
                const mx = Math.max(img.data[o], img.data[o + 1], img.data[o + 2])
                ink.push(clamp((mn - 0.45 * cal.white) / (0.35 * cal.white)))
                dark.push(clamp((90 - mx) / 50))
              }
            }
            crops.push({ shot, cell: `${box.x},${box.y}`, digit: Number(ch), w, h, ink, dark, img, rect, white: cal.white })
          })
      }),
    )
  }
  await Promise.all(workers.map((w) => w.terminate()))

  const templates: DigitTemplate[] = []
  const counts: string[] = []
  for (const group of [false, true]) {
    for (let d = 0; d <= 9; d++) {
      const of = crops.filter((c) => c.digit === d && live(c.shot) === group)
      if (!of.length) continue
      templates.push(average(d, of))
      counts.push(`${group ? 'capture' : 'screenshot'} ${d}: ${of.length}`)
    }
  }
  const set: TemplateSet = { height: HEIGHT, templates }
  writeFileSync(
    'src/data/digits.json',
    JSON.stringify({
      note: 'Generated by scripts/build-digits.ts from the screenshots in testdata/. Do not edit.',
      builtAt: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
      ...set,
    }),
  )
  console.log(`${templates.length} templates from ${crops.length} digits (${counts.join(', ')})`)

  // Read every crop back: a label the templates disagree with is listed.
  const reader = new DigitReader(set, HEIGHT)
  for (const c of crops) {
    const got = reader.classify(c.img, c.rect, c.white)
    if (got.digit !== c.digit) console.log(`check ${c.shot} ${c.cell}: labelled ${c.digit}, reads ${got.digit} (${got.score.toFixed(3)} vs ${got.second.toFixed(3)})`)
  }
}, 600_000)
