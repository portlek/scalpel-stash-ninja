import { describe, expect, it } from 'vitest'
import { currencyIcons } from '../../src/core/currency-icons'
import { roughMeasure } from '../../src/core/draw'
import { priceBook } from '../../src/core/prices'
import { priceLabels, renderSvg } from '../../src/runes/labels'
import { parseReward } from '../../src/runes/parse'
import { readRewards } from '../../src/runes/read'
import type { Row } from '../../src/runes/rows'
import type { Reading } from '../../src/runes/read'
import { busiestPair, type Pair } from '../../src/core/pairs'
import { DEFAULT_CONFIG } from '../../src/settings'
import { prices } from '../support'

const entries = prices('runes/prices.json')

describe('readRewards', () => {
  const page = { width: 200, height: 100, data: new Uint8ClampedArray(200 * 100 * 4).fill(230) }
  const row = { x0: 0, x1: 200, y0: 20, y1: 60, textX0: 100, textY0: 30, textY1: 50 } as Row
  const read = async (texts: string[], gain: number) => (await readRewards(page, async () => texts.shift() ?? '', { rows: [row], gain }))[0].reward?.stack ?? null

  it('reads an unclear stack size again', async () => {
    expect(await read(['Ix Exalted Orb', '3x Exalted Orb'], 5)).toBe(3)
    expect(await read(['3x Exalted Orb', '8x Exalted Orb'], 5)).toBe(3)
  })
  it('gives no price in a bright picture when it stays unclear', async () => {
    expect(await read(['Ix Exalted Orb', 'Ix Exalted Orb', 'x Exalted Orb'], 5)).toBeNull()
    expect(await read(['Ix Exalted Orb', 'Ix Exalted Orb'], 1)).toBe(1)
  })
})

describe('parseReward', () => {
  it('reads the stack and the name', () => {
    expect(parseReward("6x Blacksmith's Whetstone")).toEqual({ stack: 6, name: "Blacksmith's Whetstone", clear: true })
    expect(parseReward('4x Arcanist’s Etcher')).toEqual({ stack: 4, name: "Arcanist's Etcher", clear: true })
  })
  it('drops junk around the line', () => {
    expect(parseReward("Li 6x Armourer's Scrap:")).toEqual({ stack: 6, name: "Armourer's Scrap", clear: true })
    expect(parseReward('| 2x Thaumaturgic Flux (Level 19).')).toEqual({ stack: 2, name: 'Thaumaturgic Flux (Level 19)', clear: true })
  })
  it('fixes OCR slips in the stack', () => {
    expect(parseReward('lx Perfect Flux')).toEqual({ stack: 1, name: 'Perfect Flux', clear: false })
    expect(parseReward('lox Greater Iron Rune')).toEqual({ stack: 10, name: 'Greater Iron Rune', clear: false })
  })
  it('knows an "Nx" of which the digit was not seen', () => {
    expect(parseReward('x Exalted Orb')).toEqual({ stack: 1, name: 'Exalted Orb', clear: false })
  })
  it('takes a line without a stack as one item', () => {
    expect(parseReward('Perfect Flux')).toEqual({ stack: 1, name: 'Perfect Flux', clear: false })
  })
  it('rejects lines without a name', () => {
    expect(parseReward('6x')).toBeNull()
    expect(parseReward('—')).toBeNull()
  })
})

/** poe.ninja exchange details of Blacksmith's Whetstone, 2026-12-07. */
const WHETSTONE_PAIRS: Pair[] = [
  { currency: 'divine', rate: 0.01212, volumePerHour: 0.6667 },
  { currency: 'exalted', rate: 4.24, volumePerHour: 0.4257 },
  { currency: 'chaos', rate: 0.6667, volumePerHour: 1.96 },
]

describe('auto currency by volume', () => {
  const book = priceBook(entries, 2)
  const row = { x0: 0, y0: 0, x1: 10, y1: 10, textX0: 0, textY0: 2, textY1: 8 }
  const reading = (text: string, stack: number, name: string): Reading => ({ row, text, reward: { stack, name, clear: true } })
  const readings = [reading('6x Whetstone', 6, "Blacksmith's Whetstone"), reading('4x Etcher', 4, "Arcanist's Etcher")]

  it('picks the pair with the highest volume', () => {
    expect(busiestPair(WHETSTONE_PAIRS)?.currency).toBe('chaos')
    expect(busiestPair([{ currency: 'mirror', rate: 1, volumePerHour: 99 }])).toBeNull()
    expect(busiestPair([])).toBeNull()
  })

  it("shows an item in its busiest pair's currency, at poe.ninja's value", () => {
    const busiest = new Map([["Blacksmith's Whetstone", busiestPair(WHETSTONE_PAIRS)]])
    const { labels } = priceLabels(readings, book, DEFAULT_CONFIG, busiest)
    // 5.82 ex each / 92.03 ex per chaos, not the chaos pair's own 0.6667.
    expect(labels[0].text).toBe('0.38 c')
    expect(labels[0].sub).toBe('0.06 ea')
    // No volume data: the plain auto rule (exalted below one divine).
    expect(labels[1].text).toMatch(/ ex$/)
  })

  it('ignores volume when a currency is chosen', () => {
    const busiest = new Map([["Blacksmith's Whetstone", busiestPair(WHETSTONE_PAIRS)]])
    const { labels } = priceLabels(readings, book, { ...DEFAULT_CONFIG, currency: 'exalted' }, busiest)
    expect(labels[0].text).toMatch(/ ex$/)
  })
})

describe('renderSvg', () => {
  const row = { x0: 0, y0: 100, x1: 400, y1: 150, textX0: 100, textY0: 115, textY1: 135 }
  const label = { row, text: '34.9 ex', amount: '34.9', unit: 'exalted' as const, sub: '5.82 ea', tone: 'best' as const }

  it('draws a currency icon and abbreviation when an icon URL is provided', () => {
    const svg = renderSvg([label], 1920, 1080, roughMeasure, 'Runes of Aldur', { exalted: 'https://example.com/ex.png' })
    expect(svg).toContain('<image href="https://example.com/ex.png"')
    expect(svg).toContain('>34.9</text>')
    expect(svg).toContain('>ex</text>')
  })

  it('falls back to text unit when no icon URL is provided', () => {
    const svg = renderSvg([label], 1920, 1080, roughMeasure)
    expect(svg).toContain('>34.9 ex</text>')
    expect(svg).not.toContain('<image')
  })

  it('provides bundled fallback currency icons outside Scalpel', () => {
    const icons = currencyIcons(2)
    expect(icons.exalted).toMatch(/^data:image\/png;base64,/)
    expect(icons.chaos).toMatch(/^data:image\/png;base64,/)
    expect(icons.divine).toMatch(/^data:image\/png;base64,/)
  })
})

describe('renderSvg', () => {
  it('starts every label at one x, whatever each plate measured', () => {
    const row = (x1: number, y: number) => ({ x0: 0, y0: y, x1, y1: y + 50, textX0: 100, textY0: y + 15, textY1: y + 35 })
    const labels = [670, 667, 669].map((x1, i) => ({ row: row(x1, 100 + i * 60), text: '1 ex', tone: 'normal' as const }))
    const xs = [...renderSvg(labels, 1920, 1080, roughMeasure).matchAll(/<rect x="(\d+)"/g)].map((m) => Number(m[1]))
    expect(xs).toEqual([719, 719, 719])
  })
})
