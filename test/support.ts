/** Loading the pictures in testdata/ and reading text under Node, for the tests. */

import { readFileSync } from 'node:fs'
import type { PriceEntry } from '@scalpelpoe/plugin-sdk'
import sharp, { type Sharp } from 'sharp'
import { createWorker } from 'tesseract.js'
import type { Rgba } from '../src/core/image'
import { type DIGIT_PARAMS, type LINE_PARAMS, type Ocr, ocrPool, tesseractOcr } from '../src/core/ocr'
import { type Curve, linear, srgb } from '../src/core/tone'

export const asSharp = (img: Rgba): Sharp =>
  sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength), { raw: { width: img.width, height: img.height, channels: 4 } })

/** An overlay's SVG for sharp, which knows no CSS variables: with their
 *  fallbacks, Scalpel's default theme. */
export const svgInput = (svg: string) => Buffer.from(svg.replace(/var\(--[\w-]+, ((?:[^()]|\([^()]*\))*)\)/g, '$1'))

/** A picture as it is, or first taken through `change`. */
export async function picture(file: string, change: (s: Sharp) => Sharp = (s) => s): Promise<Rgba> {
  const { data, info } = await change(sharp(`testdata/${file}`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength) }
}

/** `img` at (`x`, `y`) of an otherwise black frame. */
export function placed(img: Rgba, [width, height, x, y]: readonly [number, number, number, number]): Rgba {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let r = 0; r < img.height; r++) data.set(img.data.subarray(r * img.width * 4, (r + 1) * img.width * 4), ((r + y) * width + x) * 4)
  return { width, height, data }
}

/** The stash screenshots are crops of the top-left of a 2560x1440 game window. */
export const stashFrame = async (name: string, width = 2560) => placed(await picture(`stash/${name}.png`), [width, 1440, 0, 0])

/** Where the crops of the runes list sit on a frame: its width and height, and x, y. */
const RUNES_AT: Record<string, [number, number, number, number]> = {
  'runeshape5-crop': [2560, 1440, 0, 160],
  'runeshape2-crop': [2560, 1440, 484, 177],
  'runeshape3-crop': [1920, 1080, 0, 0],
  'runeshape4-crop': [1920, 1080, 0, 410],
  'runeshape6-crop': [1920, 1080, 0, 120],
  'runeshape7-crop': [1920, 1080, 0, 120],
  'runeshape8-crop': [1920, 1080, 0, 95],
  'runeshape9-crop': [1920, 1080, 0, 95],
  'runeshape10-crop': [2560, 1440, 0, 140],
}

export async function runesFrame(name: string): Promise<Rgba> {
  const img = await picture(`runes/${name}.png`)
  return RUNES_AT[name] ? placed(img, RUNES_AT[name]) : img
}

/** A crop of the Currency Exchange's item list, on a game window `height` px tall. */
export async function exchangeFrame(name: string, height = 1440): Promise<Rgba> {
  const k = height / 1440
  const img = await picture(`exchange/${name}.png`, (s) => (k === 1 ? s : s.resize({ height: Math.round(1202 * k) })))
  return placed(img, [Math.round(2560 * k), height, Math.round(663 * k), Math.round(120 * k)])
}

/** A Ritual capture, resized to a frame `height` px tall. */
export const ritualFrame = (file: string, height: number, change: (s: Sharp) => Sharp = (s) => s) => picture(`ritual/${file}`, (s) => change(s).resize({ height }))

/** A saved poe.ninja snapshot in Scalpel's price format. */
export const prices = (file: string) => (JSON.parse(readFileSync(`testdata/${file}`, 'utf-8')) as { entries: PriceEntry[] }).entries

export async function nodeOcr(params: typeof LINE_PARAMS | typeof DIGIT_PARAMS): Promise<{ ocr: Ocr; stop: () => Promise<unknown> }> {
  const workers = await Promise.all(
    [0, 1].map(async () => {
      const w = await createWorker('eng', 1, { cachePath: 'node_modules/.cache/tesseract' })
      await w.setParameters(params as never)
      return w
    }),
  )
  const encode = (img: Rgba) => asSharp(img).png().toBuffer()
  return { ocr: ocrPool(workers.map((w) => tesseractOcr(w, encode))), stop: () => Promise.all(workers.map((w) => w.terminate())) }
}

const curve = (f: (v: number) => number): Curve => {
  const lut = Uint8Array.from({ length: 256 }, (_, v) => Math.max(0, Math.min(255, Math.round(f(v)))))
  return [lut, lut, lut]
}
const gain = (k: number) => curve((v) => srgb(linear(v) * k))

/** What displays and captures do to the game's colours, as reported by users
 *  or a little past that. */
export const SHIFTS: Record<string, Curve> = {
  'HDR 2x': gain(2),
  'HDR 3x': gain(3),
  'HDR 5.4x': gain(5.4),
  'HDR 7x': gain(7),
  dark: gain(0.7),
  'limited RGB range': curve((v) => 16 + (v * 219) / 255),
  'low gamma': curve((v) => 255 * (v / 255) ** 0.8),
  'high gamma': curve((v) => 255 * (v / 255) ** 1.25),
}
