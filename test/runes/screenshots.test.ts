/**
 * End-to-end check on saved Runeshape Combinations screenshots: row finding,
 * tesseract OCR and price matching against a saved poe.ninja snapshot (Runes
 * of Aldur, so the drawn labels carry that league).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { currencyIcons } from '../../src/core/currency-icons'
import { roughMeasure } from '../../src/core/draw'
import type { Rgba } from '../../src/core/image'
import { LINE_PARAMS, type Ocr } from '../../src/core/ocr'
import { priceBook } from '../../src/core/prices'
import { priceLabels, renderSvg } from '../../src/runes/labels'
import { readRewards } from '../../src/runes/read'
import { findList, findRows, listPart } from '../../src/runes/rows'
import { steadyFrame } from '../../src/runes/steady'
import { DEFAULT_CONFIG } from '../../src/settings'
import { asSharp, nodeOcr, runesFrame as load, svgInput } from '../support'
import { CASES, runesPrices } from './cases'

const entries = runesPrices()

let ocr: Ocr
let stop: () => Promise<unknown>

beforeAll(async () => {
  ;({ ocr, stop } = await nodeOcr(LINE_PARAMS))
}, 120_000)

afterAll(() => stop())

describe('screenshots', () => {
  const book = priceBook(entries, 2)
  for (const [name, expected] of Object.entries(CASES)) {
    it(name, async () => {
      const img = await load(name)
      const readings = await readRewards(img, ocr)
      const got = readings.map((r) => {
        const m = r.reward && book.find(r.reward.name)
        return r.reward && m ? `${r.reward.stack}x ${m.name}` : `?? ${r.text}`
      })
      mkdirSync('test-output', { recursive: true })
      writeFileSync(
        `test-output/${name}.log`,
        readings.map((r, i) => `${JSON.stringify(r.text)} -> ${got[i]}  row y ${r.row.y0}-${r.row.y1}, text y ${r.row.textY0}-${r.row.textY1}`).join('\n'),
      )
      // The text line sits inside its plate.
      for (const r of readings) {
        expect(r.row.textY0).toBeGreaterThanOrEqual(r.row.y0)
        expect(r.row.textY1).toBeLessThanOrEqual(r.row.y1)
      }
      // The overlay's labels drawn on the screenshot, to look at.
      const { labels } = priceLabels(readings, book, DEFAULT_CONFIG)
      const svg = renderSvg(labels, img.width, img.height, roughMeasure, 'Runes of Aldur', currencyIcons(2))
      await asSharp(img)
        .composite([{ input: svgInput(svg), top: 0, left: 0 }])
        .png()
        .toFile(`test-output/${name}.png`)
      expect(got).toEqual(expected)
    }, 60_000)
  }
})

// The plugin reads the part of the frame the list is in, at most 1080 px tall.
describe('as the plugin reads it', () => {
  const book = priceBook(entries, 2)
  for (const [name, expected] of Object.entries(CASES)) {
    it(name, async () => {
      const img = listPart(await load(name))
      expect(img.height).toBeLessThanOrEqual(1080)
      const got = (await readRewards(img, ocr)).map((r) => {
        const m = r.reward && book.find(r.reward.name)
        return r.reward && m ? `${r.reward.stack}x ${m.name}` : `?? ${r.text}`
      })
      expect(got).toEqual(expected)
    }, 60_000)
  }
})

describe('dark picture', () => {
  // Issue #3: a picture a little darker than the plates' usual colours had no
  // rows at all.
  const book = priceBook(entries, 2)
  for (const k of [0.9, 0.8]) {
    for (const [name, expected] of Object.entries(CASES)) {
      if (name === 'runeshape10-crop') continue // clipped: not a picture's own colours
      it(`${name} at ${k}x`, async () => {
        const img = await load(name)
        for (let i = 0; i < img.data.length; i++) if (i % 4 !== 3) img.data[i] *= k
        const readings = await readRewards(img, ocr)
        const got = readings.map((r) => {
          const m = r.reward && book.find(r.reward.name)
          return r.reward && m ? `${r.reward.stack}x ${m.name}` : `?? ${r.text}`
        })
        expect(got).toEqual(expected)
      }, 60_000)
    }
  }
})

describe('rows', () => {
  // The game world right of the list can be sand or rock the colour of a
  // plate: it must not join two plates across the dark page between them.
  it('ignores plate-coloured ground right of the list', async () => {
    const img = await load('runeshape4-crop')
    const plain = findRows(img).map((r) => [r.y0, r.y1])
    for (let y = 0; y < img.height; y++) {
      for (let x = 720; x < 900; x++) img.data.set([190, 170, 140, 255], (y * img.width + x) * 4)
    }
    expect(plain).toHaveLength(5)
    expect(findRows(img).map((r) => [r.y0, r.y1])).toEqual(plain)
    expect(findList(img).rows.map((r) => [r.y0, r.y1])).toEqual(plain)
  })

  // In-game 2026-12-17, cropped: the right edge of one plate (Level 16) ran on
  // into the page at the gain that found the most rows, which dropped it.
  it('fills in a row that the best gain missed', async () => {
    const img = await load('runeshape7-crop')
    const tops = [154, 201, 249, 296, 343, 389, 438, 485, 532, 580, 627]
    for (const k of [1, 0.97, 0.94, 0.9]) {
      const dark = { ...img, data: img.data.map((v, i) => (i % 4 === 3 ? v : v * k)) }
      const { rows } = findList(dark)
      expect(rows).toHaveLength(tops.length)
      rows.forEach((r, i) => expect(Math.abs(r.y0 - tops[i])).toBeLessThanOrEqual(2))
    }
  })

  // In-game 2026-12-17, cropped: the row scrolled halfway out at the top was
  // filled in and drew a "???" label.
  it('leaves out a row cut by the top of the list', async () => {
    const { rows } = findList(await load('runeshape8-crop'))
    expect(rows.map((r) => r.y0).filter((y) => y < 175)).toEqual([])
    expect(rows.length).toBeGreaterThanOrEqual(3)
  })

  // In-game 2026-12-17, cropped: two rewards above a page of darker
  // undiscovered ones, run together at the gain that suits those.
  it('keeps rewards apart above undiscovered ones', async () => {
    const tops = findList(await load('runeshape9-crop')).rows.map((r) => r.y0)
    expect(tops.slice(0, 2)).toEqual([154, 201])
  })
})

describe('half-drawn frames', () => {
  // In-game 2026-12-17: one capture in about fifty had the game world where
  // part of the list should be, and the rows there got no label.
  const torn = (img: Rgba, y0: number, y1: number): Rgba => {
    const data = img.data.slice()
    for (let i = y0 * img.width * 4; i < y1 * img.width * 4; i++) if (i % 4 !== 3) data[i] = 40
    return { ...img, data }
  }
  const feed = (frames: Rgba[]) => async () => frames.shift() ?? null

  it('keeps the first frame when the next one agrees', async () => {
    const img = await load('runeshape7-crop')
    const r = await steadyFrame(img, feed([img, img, img]))
    expect(r.rows).toHaveLength(11)
    expect(r.frames).toBe(2)
  })
  it('moves on from a half-drawn frame', async () => {
    const img = await load('runeshape7-crop')
    const r = await steadyFrame(torn(img, 460, 610), feed([img, img, img]))
    expect(r.img).toBe(img)
    expect(r.rows).toHaveLength(11)
    expect(r.frames).toBe(3)
  })
  it('ignores a half-drawn frame after a whole one', async () => {
    const img = await load('runeshape7-crop')
    const r = await steadyFrame(img, feed([torn(img, 460, 610), img, img]))
    expect(r.img).toBe(img)
    expect(r.rows).toHaveLength(11)
  })
  it('makes do when no more frames come', async () => {
    const img = await load('runeshape7-crop')
    expect((await steadyFrame(img, feed([]))).rows).toHaveLength(11)
  })
})
