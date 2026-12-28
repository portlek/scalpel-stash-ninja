import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Rgba } from '../../src/core/image'
import { LINE_PARAMS, type Ocr } from '../../src/core/ocr'
import { normName } from '../../src/core/prices'
import { applyCurve } from '../../src/core/tone'
import { readTiles } from '../../src/exchange/read'
import { findTiles } from '../../src/exchange/tiles'
import { exchangeFrame, nodeOcr, SHIFTS } from '../support'

const of = (kind: string, names: string) => names.split(', ').map((n) => `${kind} Essence of ${n}`)
/** The whole tiles on want-essences.png; its first row is cut off. */
const NAMES = [
  ...of('Greater', 'Grounding, Abrasion, Battle, Sorcery, Ruin, Command, Haste, Alacrity, Seeking, Opulence'),
  ...of('Perfect', 'the Body, the Mind, Enhancement, Abrasion, Flames, Insulation, Ice, Thawing, Electricity, Grounding, Ruin, Command'),
  ...of('Perfect', 'Battle, Sorcery, Haste, Alacrity, the Infinite, Seeking, Opulence'),
  ...['Hysteria', 'Delirium', 'Horror', 'Insanity', 'the Abyss', 'the Breach', 'the Sanguar'].map((n) => `Essence of ${n}`),
  'Bloodbound Essence',
]

let ocr: Ocr
let stop: () => Promise<unknown>
beforeAll(async () => {
  ;({ ocr, stop } = await nodeOcr(LINE_PARAMS))
}, 120_000)
afterAll(() => stop())

const read = async (img: Rgba) => (await readTiles(img, findTiles(img), ocr)).map((t) => normName(t.text))

describe('the Currency Exchange window', () => {
  it('reads every whole tile', async () => {
    expect(await read(await exchangeFrame('want-essences'))).toEqual(NAMES.map(normName))
  }, 30_000)

  it.each(Object.keys(SHIFTS))('reads them whatever the colours: %s', async (shift) => {
    expect(await read(applyCurve(await exchangeFrame('want-essences'), SHIFTS[shift]))).toEqual(NAMES.map(normName))
  }, 30_000)

  it.each([1080, 900, 2160])('finds them in a window %i px tall', async (height) => {
    expect(findTiles(await exchangeFrame('want-essences', height))).toHaveLength(NAMES.length)
  })
})
