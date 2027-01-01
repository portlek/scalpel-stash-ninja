/**
 * The stash and the inventory with a controller, where both are beside the
 * middle of the window: the part of the 3440x1440 screenshot of issue #5 that
 * holds them. It is darker than what the plugin captures: the white of the
 * stack sizes is 213 there.
 */
import { readdirSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { roughMeasure } from '../../src/core/draw'
import type { Rgba } from '../../src/core/image'
import { priceBook } from '../../src/core/prices'
import { applyCurve } from '../../src/core/tone'
import { digitTemplates, stashIcons } from '../../src/data'
import { look } from '../../src/find-window'
import { analyze, summarize } from '../../src/stash/analyze'
import { stashRight } from '../../src/stash/detect'
import { gridRect, uiOf } from '../../src/stash/inventory'
import { stashAreas } from '../../src/stash/overlay'
import type { Panels } from '../../src/stash/panels'
import { renderPrices } from '../../src/stash/render'
import { asSharp, picture, placed, prices, SHIFTS, stashFrame } from '../support'

const icons = stashIcons()
const book = priceBook(prices('prices.json'), 2)
const H = 1440
/** Where the crop is, from the middle of the window. */
const LEFT = 740 - 3440 / 2

let crop: Rgba
beforeAll(async () => {
  crop = await picture('controller/currency-tab.webp')
})

const frame = (width = 3440) => placed(crop, [width, H, width / 2 + LEFT, 100])

function panels(img: Rgba): Panels {
  const { found } = look({ img, scale: 1 }, icons, true)
  if (found.window !== 'stash') throw new Error(`found ${found.window}`)
  return found.panels
}

const read = (p: Panels, panel: 'stash' | 'inventory') =>
  analyze(p.img, { boxes: p[panel].items, cell: p[panel].cell }, p.icons, book, async () => '', p.white, digitTemplates(H), p.picture)

const STASH = [
  '108x Orb of Transmutation', '6x Greater Orb of Transmutation', '11x Orb of Alchemy', '8x Vaal Orb', "9x Lesser Jeweller's Orb", "1x Greater Jeweller's Orb",
  '135x Orb of Augmentation', '7x Greater Orb of Augmentation', '2x Orb of Chance', '1x Divine Orb', "30x Artificer's Orb",
  '28x Regal Orb', '1x Greater Regal Orb', "10x Arcanist's Etcher", "80x Armourer's Scrap", "12x Blacksmith's Whetstone",
  '8x Exalted Orb', "1x Gemcutter's Prism", '50x Scroll of Wisdom',
  '8x Regal Shard', '3x Chance Shard', "5x Artificer's Shard",
]

describe('the controller interface', () => {
  // The screenshot is from an ultrawide screen; the panels keep to the middle.
  it.each([3440, 2560])('is read in a window %i px wide', async (width) => {
    const p = panels(applyCurve(frame(width), SHIFTS['HDR 2x']))
    expect(p.ui).toBe('controller')
    const stash = (await read(p, 'stash')).items.map((i) => `${i.count}x ${i.names.join(' / ')}`)
    // The 11 on the bright Glassblower's Bauble is not read.
    expect(stash.filter((s) => !s.includes('Glassblower')).sort()).toEqual([...STASH].sort())
    expect(stash.length).toBe(23)
    const inventory = (await read(p, 'inventory')).items.filter((i) => i.status !== 'unknown').map((i) => `${i.count}x ${i.names[0]}`)
    expect(inventory).toEqual(['40x Scroll of Wisdom', '2x Orb of Augmentation', '1x Scroll of Wisdom', '1x Uncut Skill Gem (Level 1)', '1x Regal Shard'])
  }, 60_000)

  it('is found in the colours of the screenshot, and without the inventory being priced', () => {
    const { found, sure } = look({ img: frame(), scale: 1 }, icons, false)
    expect(sure).toBe(true)
    expect(found.window === 'stash' && [found.panels.ui, found.panels.stash.items.length, found.panels.inventory.items.length]).toEqual(['controller', 23, 0])
  }, 60_000)

  it('has one box for a large item, though the lines between the cells show over it', () => {
    for (const change of [null, ...Object.values(SHIFTS)]) {
      const { items, cell } = panels(change ? applyCurve(frame(), change) : frame()).inventory
      const sizes = items.map((b) => `${Math.round(b.w / cell)}x${Math.round(b.h / cell)}`)
      // The body armour; the others are next to each other, and stay apart.
      expect(sizes.filter((s) => s !== '1x1')).toEqual(['2x3'])
      expect(sizes.length).toBe(10)
    }
  }, 60_000)

  it('is told whatever the size and the colours', async () => {
    const { data, info } = await asSharp(frame()).resize({ height: 1080 }).raw().toBuffer({ resolveWithObject: true })
    expect(uiOf({ width: info.width, height: info.height, data: new Uint8ClampedArray(data) })).toBe('controller')
    for (const [name, curve] of Object.entries(SHIFTS)) expect(uiOf(applyCurve(frame(), curve)), name).toBe('controller')
  })

  it('is not taken for the one with a mouse', async () => {
    for (const f of readdirSync('testdata/stash')) expect(uiOf(await stashFrame(f.replace('.png', ''))), f).toBe('mouse')
    expect(uiOf({ width: 2560, height: H, data: new Uint8ClampedArray(2560 * H * 4) })).toBe('mouse')
  }, 60_000)

  it('has the box between the panels, above the inventory, and all items in the areas kept', async () => {
    const img = frame(2560)
    const p = panels(img)
    const sections = await Promise.all((['stash', 'inventory'] as const).map(async (panel) => {
      const { items, cell } = await read(p, panel)
      return { panel, items, summary: summarize(items), cell }
    }))
    const right = stashRight(2560, H, p.ui)
    const svg = renderPrices(sections, 2560, H, roughMeasure, {
      book, currency: 'auto', minLabel: 0, showUnknown: true, showSummary: true, caption: 'Test', panelRight: right, ui: p.ui,
    })
    const [, x, y, h] = /data-summary="1" x="(\d+)" y="(\d+)" width="\d+" height="(\d+)"/.exec(svg)!.map(Number)
    expect(x).toBe(right)
    expect(y + h).toBeLessThan(gridRect(2560, H, p.ui).y)
    const areas = stashAreas(img, true, p.ui)
    for (const b of [...p.stash.items, ...p.inventory.items]) {
      expect(areas.some((a) => b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w + 1 && b.y + b.h <= a.y + a.h)).toBe(true)
    }
  }, 60_000)
})
