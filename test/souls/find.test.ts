/** Finding the Well of Souls and its colours, and what is drawn beside it. */
import { describe, expect, it } from 'vitest'
import { roughMeasure } from '../../src/core/draw'
import type { Rgba } from '../../src/core/image'
import { applyCurve } from '../../src/core/tone'
import { stashIcons } from '../../src/data'
import { look } from '../../src/find-window'
import { findSouls } from '../../src/souls/find'
import { matchMod } from '../../src/souls/mods'
import { renderSouls, type SoulsView } from '../../src/souls/render'
import { SHIFTS } from '../support'

/** Three lines in the colour of the choices, with the soft edges letters have:
 *  in a very bright picture only those keep a colour. */
function well(): Rgba {
  const [width, height] = [1920, 1080]
  const data = new Uint8ClampedArray(width * height * 4)
  for (const top of [500, 574, 649]) {
    for (let y = top; y < top + 12; y++) for (let x = 540; x <= 800; x += 4) data.set([161, 175, 136, 255, 88, 96, 74, 255], (y * width + x) * 4)
  }
  return { width, height, data }
}

it('finds the choices, and how much brighter the picture is', () => {
  expect(findSouls(well())?.gain).toBe(1)
  for (const [name, gain] of [['HDR 2x', 2], ['HDR 3x', 3], ['dark', 0.7]] as const) expect(findSouls(applyCurve(well(), SHIFTS[name]))!.gain, name).toBeCloseTo(gain, 1)
})

it.each(Object.keys(SHIFTS))('is the open window whatever the colours: %s', (name) => {
  expect(look({ img: applyCurve(well(), SHIFTS[name]), scale: 1 }, stashIcons(), true).found.window).toBe('souls')
})

const mods = ['14% increased Rarity of Items found', '3.4 Life Regeneration per second', '20% increased effect of Arcane Surge on you'].map((line) => matchMod(line, { baseType: 'Chain Tiara', itemLevel: 0 }))
const draw = (o: Partial<SoulsView> = {}) => {
  const { choices } = findSouls(well())!
  return renderSouls(choices, mods, { width: 1920, height: 1080, title: 'Chain Tiara', measure: roughMeasure, ...o })
}

it('draws the tier of each choice, its roll and its range', () => {
  const svg = draw({ affix: 'Suffix', kind: 'Helmet' })
  for (const text of ['Chain Tiara', 'Suffix', 'Helmet', 'T2', 'T6', 'T1', '14', '3.4', '3.1–4']) expect(svg).toContain(`>${text}</text>`)
  expect(svg).toMatch(/>[^<]*11–14[^<]*<\/text>/)
})

describe('the place of the labels', () => {
  const box = (svg: string) => {
    const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((k) => Number(new RegExp(`data-summary="1"[^>]* ${k}="(-?[\\d.]+)"`).exec(svg)![1]))
    return { x, y, w, h }
  }
  it('is right of the choices, or left where there is no room', () => {
    const right = box(draw())
    expect(right.x).toBeGreaterThan(803)
    expect(right.x + right.w).toBeLessThan(1920)
    const left = box(draw({ width: 1000 }))
    expect(left.x).toBeGreaterThanOrEqual(0)
    expect(left.x + left.w).toBeLessThan(540)
    expect(left.y).toBe(right.y)
  })
  it('is where they were dragged to, all of them together', () => {
    const start = draw()
    const moved = draw({ spot: { x: 0.5, y: 0.1 } })
    expect(box(moved)).toMatchObject({ x: 960, y: 108, w: box(start).w, h: box(start).h })
    const tier = (svg: string) => Number(/ y="([\d.]+)"[^>]*>T6</.exec(svg)![1])
    expect(tier(moved) - tier(start)).toBeCloseTo(108 - box(start).y, 0)
  })
  it('is beside the choices again when mounted near there', () => {
    const { x, y } = box(draw())
    expect(box(draw({ spot: { edge: 'after', y: (y + 30) / 1080 } }))).toMatchObject({ x, y })
    expect(box(draw({ spot: { edge: 'after', y: 0.1 } }))).toMatchObject({ x, y: 108 })
  })
})
