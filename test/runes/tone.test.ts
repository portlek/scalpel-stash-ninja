import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { LINE_PARAMS, type Ocr } from '../../src/core/ocr'
import { priceBook } from '../../src/core/prices'
import { applyCurve } from '../../src/core/tone'
import { readRewards } from '../../src/runes/read'
import { listPart } from '../../src/runes/rows'
import { nodeOcr, runesFrame as load, SHIFTS } from '../support'
import { CASES, runesPrices } from './cases'

let ocr: Ocr
let stop: () => Promise<unknown>

beforeAll(async () => {
  ;({ ocr, stop } = await nodeOcr(LINE_PARAMS))
}, 120_000)

afterAll(() => stop())

describe('whatever the colours', () => {
  // The plates go white with HDR on, and the page turns the beige the plates
  // were; from about 5x up the page is white as well.
  const book = priceBook(runesPrices(), 2)
  for (const [shift, curve] of Object.entries(SHIFTS)) {
    for (const [name, expected] of Object.entries(CASES)) {
      // Clipped already, and at 7x the thin letters of runeshape6 are gone.
      if (name === 'runeshape10-crop' || (name === 'runeshape6-crop' && shift === 'HDR 7x')) continue
      it(`${name}, ${shift}`, async () => {
        const img = listPart(applyCurve(await load(name), curve))
        const got = (await readRewards(img, ocr)).map((r) => {
          const m = r.reward && book.find(r.reward.name)
          return r.reward && m ? `${r.reward.stack}x ${m.name}` : `?? ${r.text}`
        })
        expect(got).toEqual(expected)
      }, 60_000)
    }
  }
})
