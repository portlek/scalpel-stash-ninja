import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { roughMeasure } from '../../src/core/draw'
import type { Rgba } from '../../src/core/image'
import { priceBook } from '../../src/core/prices'
import { digitTemplates, ritualIcons } from '../../src/data'
import { type Reading, rewardSteps } from '../../src/ritual/rewards'
import type { Spot } from '../../src/core/spot'
import { sameRewards } from '../../src/ritual/steady'
import { RitualReader } from '../../src/ritual/tone'
import { renderPartial } from '../../src/ritual/view'
import { ritualFrame, svgInput } from '../support'

const icons = ritualIcons()
const read = (img: Rgba) => new RitualReader(icons).read(img, digitTemplates(img.height))
const names = (r: Reading | null) => r?.rewards.map((x) => `${x.col},${x.row} ${x.count}x ${x.items.map((i) => i.name).join('/')}`)

async function under(img: Rgba, svg: string): Promise<Rgba> {
  const raw = { width: img.width, height: img.height, channels: 4 as const }
  const data = await sharp(Buffer.from(img.data), { raw }).composite([{ input: svgInput(svg) }]).raw().toBuffer()
  return { ...img, data: new Uint8ClampedArray(data) }
}

describe('the list while the Ritual window is still read', () => {
  const list = (r: Reading, { width, height }: { width: number; height: number }, spot?: Spot) => {
    const book = priceBook([...new Set(r.rewards.flatMap((x) => x.items.map((i) => i.name)))].map((name, i) => ({ name, category: 'currency', chaosValue: i + 1 }) as never), 2)
    return renderPartial(r.rewards, r.grid, { width, height, book, currency: 'auto', caption: 'Test', measure: roughMeasure, spot }, 'Reading the rewards…')
  }

  it.each([['favours-live-1440p.webp', 1440], ['favours-poor-1440p.png', 1440], ['favours-live-1440p.webp', 1080]])('%s at %ip: changes nothing in the next capture', async (file, height) => {
    const img = await ritualFrame(file, height)
    const right = read(img)!
    const svg = list(right, img)!
    expect(svg).toContain('data-row="5"')
    const next = await under(img, svg)
    expect(sameRewards(img, next, right.grid)).toBe(true)
    expect(names(read(next))).toEqual(names(right))
  }, 60_000)

  it('is not drawn over the rewards', async () => {
    const img = await ritualFrame('favours-live-1440p.webp', 1440)
    const r = read(img)!
    expect(list(r, { width: Math.round(r.grid.x + 13 * r.grid.pitch), height: 1440 })).toBeNull()
    // Nor when it was dragged there.
    expect(list(r, img, { x: r.grid.x / img.width, y: 0.5 })).toBeNull()
    expect(list(r, img, { x: 0.8, y: 0.1 })).not.toBeNull()
  }, 30_000)

  it('gets every reward as it is recognised', async () => {
    const img = await ritualFrame('favours-live-1440p.webp', 1440)
    const seen: number[] = []
    for (const r of rewardSteps(img, icons, digitTemplates(1440))) seen.push(r.rewards.length)
    expect(seen).toEqual(Array.from({ length: 21 }, (_, i) => i + 1))
  }, 30_000)
})
