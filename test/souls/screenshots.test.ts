/** Reading captures of the Well of Souls, in all colours. */
import { mkdirSync } from 'node:fs'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { roughMeasure } from '../../src/core/draw'
import type { Rgba } from '../../src/core/image'
import { LINE_PARAMS, type Ocr } from '../../src/core/ocr'
import { applyCurve } from '../../src/core/tone'
import { stashIcons } from '../../src/data'
import { look } from '../../src/find-window'
import { kindOf, likelyKind, tierLabel } from '../../src/souls/mods'
import { isLit, readSouls } from '../../src/souls/read'
import { renderSouls } from '../../src/souls/render'
import { asSharp, nodeOcr, picture, placed, SHIFTS, svgInput } from '../support'

/** `item`: its base, where its tooltip is in the picture. */
const CASES: { file: string; item?: string; affix: 'p' | 's'; tiers: string[] }[] = [
  { file: 'quarterstaff-live.webp', affix: 'p', tiers: ['T1', 'T4', 'T5'] },
  // The tooltip is not in this picture.
  { file: 'sword-hovered-live.webp', affix: 's', tiers: ['T1', 'T1', 'T1'] },
]

let ocr: Ocr
let stop: () => Promise<unknown>
beforeAll(async () => {
  ;({ ocr, stop } = await nodeOcr(LINE_PARAMS))
  mkdirSync('test-output/souls', { recursive: true })
})
afterAll(() => stop())

const tiers = async (img: Rgba, hovered: boolean) => {
  const { found } = look({ img, scale: 1 }, stashIcons(), true)
  if (found.window !== 'souls') throw new Error(`found ${found.window}`)
  return { souls: found.souls, reading: await readSouls(found.souls, img, hovered, ocr) }
}

it.each(CASES)('reads $file', async ({ file, item, affix, tiers: expected }) => {
  const img = placed(await picture(`souls/${file}`), [2560, 1440, 0, 0])
  const { souls, reading } = await tiers(img, !!item)
  const svg = renderSouls(souls.choices, reading.mods, { width: img.width, height: img.height, title: item ?? 'Possible tiers', caption: 'Point at the item, then press the hotkey twice', kind: item ? kindOf(item) : likelyKind(reading.lines), affix: reading.affix && { p: 'Prefix', s: 'Suffix' }[reading.affix], measure: roughMeasure })
  await asSharp(img).composite([{ input: svgInput(svg) }]).png().toFile(`test-output/souls/${file.replace(/\.\w+$/, '')}.png`)
  expect(reading.mods.map(tierLabel)).toEqual(expected)
  expect(reading.item?.baseType).toBe(item)
  expect(reading.affix).toBe(affix)
  for (const [name, curve] of Object.entries(SHIFTS)) {
    expect((await tiers(applyCurve(img, curve), !!item)).reading.mods.map(tierLabel), name).toEqual(expected)
  }
}, 60_000)

// "Skills" alone on the last line, as in "15% increased Mana Cost Efficiency of
// Channelling / Skills": put into the capture above from another one.
it('finds the choices when a wrapped one ends in a single word', async () => {
  const img = placed(await picture('souls/short-line.webp'), [2560, 1440, 0, 0])
  for (const [name, curve] of Object.entries(SHIFTS)) {
    const { found } = look({ img: applyCurve(img, curve), scale: 1 }, stashIcons(), true)
    expect(found.window === 'souls' && found.souls.choices.map((c) => c.lines.length), name).toEqual([2, 2, 1])
  }
}, 60_000)

it('sees in the picture whether the item is pointed at', async () => {
  for (const [file, lit] of [['quarterstaff-live.webp', false], ['sword-hovered-live.webp', true]] as const) {
    const img = placed(await picture(`souls/${file}`), [2560, 1440, 0, 0])
    const { found } = look({ img, scale: 1 }, stashIcons(), true)
    expect(found.window === 'souls' && isLit(found.souls.img, found.souls.choices), file).toBe(lit)
  }
})
