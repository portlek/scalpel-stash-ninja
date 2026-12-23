/**
 * The inventory beside the stash, on a capture of both panels from Scalpel's
 * stream at 2560x1440 (the areas the plugin reads, the rest black). Video
 * blurs its colours: item backgrounds that are whole in a screenshot come in
 * pieces there.
 */
import { mkdirSync, readFileSync } from 'node:fs'
import type { PriceEntry } from '@scalpelpoe/plugin-sdk'
import sharp from 'sharp'
import { beforeAll, describe, expect, it } from 'vitest'
import { type Analysis, analyze, summarize } from '../src/analyze'
import { applyCurve } from '../src/calibrate'
import digitFile from '../src/data/digits.json'
import iconFile from '../src/data/icons.json'
import { stashRight } from '../src/detect'
import { TemplateReader, type TemplateSet } from '../src/digits/read'
import { throughGain } from '../src/hdr'
import { type IconFile, loadIcons } from '../src/identify'
import { findInventory, gridRect } from '../src/inventory'
import { findPanels, type Panels } from '../src/panels'
import { priceBook } from '../src/prices'
import { renderPrices, roughMeasure, type Section } from '../src/render'
import type { Rgba } from '../src/signature'

const icons = loadIcons(iconFile as IconFile)
const book = priceBook((JSON.parse(readFileSync('testdata/prices.json', 'utf-8')) as { entries: PriceEntry[] }).entries, 2)
const templates = new TemplateReader(digitFile as TemplateSet, 1440)
const W = 2560
const H = 1440
const GRID = gridRect(W, H)
const PITCH = GRID.w / 12

let both: Rgba

async function load(name: string): Promise<Rgba> {
  const { data, info } = await sharp(`testdata/${name}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const out = new Uint8ClampedArray(W * H * 4)
  for (let y = 0; y < info.height; y++) out.set(data.subarray(y * info.width * 4, (y + 1) * info.width * 4), y * W * 4)
  return { width: W, height: H, data: out }
}

beforeAll(async () => {
  both = await load('runes-tab-inventory-live')
})

/** `both` with the pixels `keep` turns down painted black. */
function only(keep: (x: number, y: number) => boolean): Rgba {
  const data = new Uint8ClampedArray(both.data)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!keep(x, y)) data.fill(0, (y * W + x) * 4, (y * W + x) * 4 + 3)
  return { width: W, height: H, data }
}

/** `img` with the inventory's last four columns copied left of the grid, `gap`
 *  px from it: where a Titan's extra 4 x 5 cells are. */
function withExtraCells(img: Rgba, gap: number): Rgba {
  const data = new Uint8ClampedArray(img.data)
  const x0 = Math.round(GRID.x + 8 * PITCH)
  const to = GRID.x - gap - (GRID.x + GRID.w - x0)
  for (let y = GRID.y; y < GRID.y + GRID.h; y++) {
    data.set(img.data.subarray((y * W + x0) * 4, (y * W + GRID.x + GRID.w) * 4), (y * W + to) * 4)
  }
  return { ...img, data }
}

const read = (p: Panels, panel: 'stash' | 'inventory') =>
  analyze(p.img, { boxes: p[panel].items, cell: p[panel].cell }, p.icons, book, async () => '', p.white, templates, p.picture)

const names = (a: Analysis) => a.items.map((i) => (i.status === 'unknown' ? '?' : `${i.count}x ${i.names.join(' / ')}`))

// Waystones (not on the currency exchange) but for these.
const INVENTORY = [...Array(12).fill('?'), '1x Breachstone', '?', '?', '40x Scroll of Wisdom']

async function draw(img: Rgba, p: Panels, file: string): Promise<string> {
  const sections: Section[] = []
  for (const panel of ['stash', 'inventory'] as const) {
    const a = await read(p, panel)
    if (a.items.length) sections.push({ panel, items: a.items, summary: summarize(a.items), cell: a.cell })
  }
  const svg = renderPrices(sections, W, H, roughMeasure, {
    book, currency: 'auto', minLabel: 0, showUnknown: true, showSummary: true, caption: 'Test', panelRight: stashRight(W, H),
  })
  mkdirSync('test-output', { recursive: true })
  await sharp(Buffer.from(img.data.buffer), { raw: { width: W, height: H, channels: 4 } }).composite([{ input: Buffer.from(svg) }]).png().toFile(`test-output/${file}.png`)
  return svg
}

const inStash = (x: number) => x < W / 2
const count = (p: Panels) => [p.stash.items.length, p.inventory.items.length]

describe('stash and inventory', () => {
  it('reads each on its own', async () => {
    const p = findPanels(both, icons, true)
    expect(names(await read(p, 'inventory'))).toEqual(INVENTORY)
    const stash = names(await read(p, 'stash'))
    expect(stash.length).toBe(27)
    expect(stash).not.toContain('?')
    // Its slot's purple tint takes most of the navy out of the usual range.
    expect(stash).toContain('2x Betrayal of Aldur')
    expect(stash).toContain('5x Ire of Aldur')
    const svg = await draw(both, p, 'inventory-both')
    expect(svg).toMatch(/>Stash ≥ [^<]+ div</)
    expect(svg).toMatch(/>Inventory [^<]+ div</)
  }, 60_000)

  it("reads a Titan's extra cells, wherever the block's frame puts them", async () => {
    for (const gap of [0, 12, 37, 70]) {
      const img = withExtraCells(both, gap)
      const p = findPanels(img, icons, true)
      const a = await read(p, 'inventory')
      expect(names(a).sort(), `gap ${gap}`).toEqual([...INVENTORY, ...INVENTORY].sort())
      if (gap !== 37) continue
      // The box with the totals leaves them free.
      const svg = await draw(img, p, 'inventory-titan')
      const box = /data-summary="1" x="\d+" y="(\d+)" width="\d+" height="(\d+)"/.exec(svg)!
      expect(Number(box[1]) + Number(box[2])).toBeLessThan(GRID.y)
    }
  }, 60_000)

  it('reads the inventory with the stash closed', async () => {
    const img = only((x) => !inStash(x))
    const p = findPanels(img, icons, true)
    expect(count(p)).toEqual([0, 16])
    expect(await draw(img, p, 'inventory-only')).not.toContain('>Stash ≥')
  }, 60_000)

  it('reads currency in the inventory, column by column', async () => {
    const a = await read(findPanels(await load('inventory-live'), icons, true), 'inventory')
    const column = (c: number) => a.items.filter((i) => Math.round((i.box.x - GRID.x) / PITCH) === c).map((i) => (i.status === 'unknown' ? '?' : `${i.count}x ${i.names.join(' / ')}`))
    expect(column(0)).toEqual(['10x Divine Orb', '10x Greater Exalted Orb', '20x Exalted Orb', '20x Greater Regal Orb', '30x Greater Orb of Augmentation'])
    expect(column(1)).toEqual(['30x Greater Orb of Augmentation', '40x Greater Orb of Transmutation', '4x Perfect Orb of Transmutation', "20x Armourer's Scrap", "6x Artificer's Orb"])
    // The last two are new on the exchange since the first icon builds.
    expect(column(2)).toEqual(["20x Greater Jeweller's Orb", '40x Scroll of Wisdom', "6x Artificer's Shard", '1x Sanguar Resin', '3x Sanguar Thread'])
    expect(a.items.length).toBe(31)
  }, 60_000)

  it('reads the stash with the inventory closed, or turned off', () => {
    expect(count(findPanels(only(inStash), icons, true))).toEqual([27, 0])
    expect(count(findPanels(both, icons, false))).toEqual([27, 0])
  }, 60_000)

  it('finds the extra cells when the rest of the inventory is empty', () => {
    const titan = withExtraCells(both, 12)
    const x0 = GRID.x + 8 * PITCH
    // The empty columns in place of the filled ones.
    const data = new Uint8ClampedArray(titan.data)
    const from = Math.round(GRID.x + 4 * PITCH)
    const to = Math.round(x0)
    for (let y = GRID.y; y < GRID.y + GRID.h; y++) {
      data.set(titan.data.subarray((y * W + from) * 4, (y * W + from + Math.round(4 * PITCH)) * 4), (y * W + to) * 4)
    }
    expect(findInventory({ ...titan, data }).items.length).toBe(16)
  })

  it('takes nothing off the grid for an item', () => {
    // The stash's cells, moved to where the inventory is.
    const data = new Uint8ClampedArray(W * H * 4)
    for (let y = 0; y < 700; y++) data.set(both.data.subarray((y + 300) * W * 4, ((y + 300) * W + 870) * 4), ((y + 730) * W + 1650) * 4)
    expect(findInventory({ width: W, height: H, data }).items.length).toBe(0)
  })

  it('reads both in an HDR capture', async () => {
    const lut = throughGain(5.4)
    const p = findPanels(applyCurve(both, [lut, lut, lut]), icons, true)
    expect(count(p)).toEqual([27, 16])
    const got = names(await read(p, 'inventory'))
    // The highlight of the item beside the scrolls glows into their cell, and
    // brightened by the gain it hides them.
    expect(got[12]).toBe('1x Breachstone')
    expect(got.slice(0, 12)).toEqual(Array(12).fill('?'))
    // The inventory alone tells the shift too.
    const alone = findPanels(applyCurve(only((x) => !inStash(x)), [lut, lut, lut]), icons, true)
    expect(count(alone)).toEqual([0, 16])
  }, 60_000)
})
