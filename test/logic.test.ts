import type { PriceEntry } from '@scalpelpoe/plugin-sdk'
import { describe, expect, it } from 'vitest'
import { type StashItem, summarize } from '../src/analyze'
import { fitChannel, shiftedDistance } from '../src/calibrate'
import { parseCount, parseDigit } from '../src/count'
import { isItemBg, panelRect } from '../src/detect'
import iconFile from '../src/data/icons.json'
import { gainCandidates, throughGain, undoGain } from '../src/hdr'
import { accepted, type IconFile } from '../src/identify'
import { convert, formatAmount, priceBook } from '../src/prices'
import { cleanConfig, DEFAULT_CONFIG } from '../src/settings'
import { byTier } from '../src/tier'
import { between, coarse, distance, FINE, fromBase64, SIG, signature, toBase64 } from '../src/signature'

const entries: PriceEntry[] = [
  { name: 'Divine Orb', category: 'currency', chaosValue: 500 },
  { name: 'Chaos Orb', category: 'currency', chaosValue: 100 },
  { name: 'Exalted Orb', category: 'currency', chaosValue: 1 },
  { name: 'Verisium', category: 'verisium', chaosValue: 0.04 },
  { name: 'Verisium', category: 'other', chaosValue: 9 },
]

describe('prices', () => {
  const book = priceBook(entries, 2)

  it('values PoE2 items in exalted orbs and knows the divine and chaos rates', () => {
    expect(book.base).toBe('exalted')
    expect(book.rates).toEqual({ exalted: 1, divine: 500, chaos: 100 })
    expect(book.value('Verisium')).toBe(0.04)
    expect(book.value('Mirror of Kalandra')).toBeNull()
  })

  it('shows divines from one divine up in auto', () => {
    expect(convert(book, 250, 'auto')).toEqual({ amount: 250, unit: 'exalted' })
    expect(convert(book, 1000, 'auto')).toEqual({ amount: 2, unit: 'divine' })
    expect(convert(book, 50, 'chaos')).toEqual({ amount: 0.5, unit: 'chaos' })
  })

  it('formats amounts compactly', () => {
    expect(formatAmount(1234)).toBe('1.2k')
    expect(formatAmount(12.34)).toBe('12.3')
    expect(formatAmount(0.5)).toBe('0.5')
    expect(formatAmount(0.001)).toBe('<0.01')
  })
})

describe('stack sizes', () => {
  it('parses OCR text', () => {
    expect(parseCount('682\n')).toBe(682)
    expect(parseCount('1O')).toBe(10)
    expect(parseCount('')).toBeNull()
    expect(parseCount('0')).toBeNull()
  })

  it('parses one digit read on its own', () => {
    expect(parseDigit('1\n')).toBe(1)
    expect(parseDigit('O')).toBe(0)
    expect(parseDigit('')).toBeNull()
    expect(parseDigit('11')).toBeNull()
  })
})

describe('tier marks', () => {
  const orbs = ['Greater Orb of Transmutation', 'Orb of Transmutation', 'Perfect Orb of Transmutation']
  it('names the tier the mark shows', () => {
    expect(byTier(orbs, 0)).toEqual(['Orb of Transmutation'])
    expect(byTier(orbs, 2)).toEqual(['Greater Orb of Transmutation'])
    expect(byTier(orbs, 3)).toEqual(['Perfect Orb of Transmutation'])
  })
  it('leaves items that are not one item in tiers alone', () => {
    const shared = ['Ancient Rune of Extraction', 'Ancient Rune of Splinters']
    expect(byTier(shared, 2)).toEqual(shared)
    expect(byTier(['Greater Regal Orb', 'Regal Orb'], 3)).toEqual(['Greater Regal Orb', 'Regal Orb'])
    expect(byTier(['Divine Orb'], 3)).toEqual(['Divine Orb'])
  })
})

describe('detection', () => {
  it('knows the item background', () => {
    expect(isItemBg(2, 2, 29)).toBe(true)
    expect(isItemBg(9, 5, 29)).toBe(true)
    expect(isItemBg(23, 11, 29)).toBe(false) // essence tab art
    expect(isItemBg(11, 11, 11)).toBe(false) // empty cell
  })

  it('reads the left part of the window, scaled with its height', () => {
    expect(panelRect(2560, 1440)).toEqual({ x: 0, y: 115, w: 922, h: 1037 })
    expect(panelRect(1920, 1080)).toEqual({ x: 0, y: 86, w: 691, h: 778 })
  })
})

describe('icons', () => {
  const file = iconFile as IconFile

  it('ships a signature for every exchange item', () => {
    expect(file.size).toBe(FINE)
    expect(file.groups.length).toBeGreaterThan(400)
    for (const g of file.groups) expect(fromBase64(g.sig).length).toBe(FINE * FINE * 3)
  })

  it('round-trips signatures and scores identical ones 0', () => {
    const img = { width: 4, height: 4, data: new Uint8ClampedArray(64).map((_, i) => (i * 37) % 256) }
    const sig = signature(img)
    expect(fromBase64(toBase64(sig))).toEqual(sig)
    expect(distance(sig, sig)).toBe(0)
  })

  it('accepts close and clear matches only', () => {
    expect(accepted(8, 20)).toBe(true)
    expect(accepted(12, 15)).toBe(false) // too close to the runner-up
    expect(accepted(20, 50)).toBe(true) // far from every other icon
    expect(accepted(30, 90)).toBe(false) // too far from everything
    // A lookalike (rune, soul core): close runner-up, but its glyph tells them apart.
    expect(accepted(19, 22, 1.6)).toBe(true)
    expect(accepted(19, 22, 1.1)).toBe(false)
    expect(accepted(25, 30, 3)).toBe(false) // still too far
  })
})

describe('summary', () => {
  const item = (name: string, status: StashItem['status'], total: number | null, count = 1): StashItem => ({
    box: { x: 0, y: 0, w: 1, h: 1 },
    status,
    names: [name],
    count,
    countBy: 'templates',
    each: total,
    total,
    best: 0,
    second: 0,
    apart: 0,
    nearest: name,
  })

  it('adds up priced items and counts the rest', () => {
    const s = summarize([item('a', 'priced', 10), item('b', 'ambiguous', 5), item('c', 'unknown', null), item('d', 'unpriced', null)])
    expect(s.total).toBe(15)
    expect(s.ambiguous).toBe(5)
    expect(s.priced).toBe(2)
    expect(s.unpriced).toBe(1)
    expect(s.unknown).toBe(1)
    expect(s.top.map((i) => i.total)).toEqual([10, 5])
  })

  it('lists each item once, with all of its stacks', () => {
    const s = summarize([item('key', 'priced', 3, 1), item('orb', 'priced', 4, 2), item('key', 'priced', 3, 1)])
    expect(s.top.map((t) => [t.names[0], t.count, t.total, t.stacks.length])).toEqual([
      ['key', 2, 6, 2],
      ['orb', 2, 4, 1],
    ])
  })
})

describe('settings', () => {
  it('falls back to defaults for missing or invalid values', () => {
    expect(cleanConfig({})).toEqual(DEFAULT_CONFIG)
    expect(cleanConfig({ currency: 'mirror', minLabel: -1, showUnknown: 'yes' })).toEqual(DEFAULT_CONFIG)
    expect(cleanConfig({ currency: 'divine', minLabel: 5, showUnknown: true, showSummary: false, inventory: false })).toEqual({
      currency: 'divine',
      minLabel: 5,
      showUnknown: true,
      showSummary: false,
      inventory: false,
    })
  })
})

describe('colour calibration', () => {
  it('fits the curve back from a shifted channel', () => {
    // Reference values and the same values lifted the way HDR capture lifts them.
    const forward = (v: number) => Math.round(17 + 207 * (v / 255) ** 0.89)
    const pairs: [number, number][] = []
    for (let i = 0; i < 4000; i++) {
      const ref = (i * 37) % 230
      pairs.push([forward(ref), ref])
    }
    const fit = fitChannel(pairs)
    expect(fit.clipped).toBe(false)
    for (const ref of [3, 28, 64, 128, 200]) expect(Math.abs(fit.back[forward(ref)] - ref)).toBeLessThanOrEqual(2)
  })

  it('fits the curve back from a channel brightened until it clips', () => {
    // HDR through an 8-bit capture: the game's white is brighter than the
    // capture's (here 3x in linear light), and everything above clips at 255.
    const lin = (v: number) => ((v / 255 + 0.055) / 1.055) ** 2.4
    const srgb = (l: number) => 255 * (1.055 * Math.min(1, l) ** (1 / 2.4) - 0.055)
    const forward = (v: number) => Math.round(srgb(3 * lin(v)))
    const pairs: [number, number][] = []
    for (let i = 0; i < 4000; i++) {
      const ref = (i * 37) % 256
      pairs.push([forward(ref), ref])
    }
    // The stack sizes' white, clipped as well.
    const fit = fitChannel(pairs, [{ ref: 254, frame: forward(254) }])
    expect(fit.clipped).toBe(true)
    for (const ref of [28, 64, 100, 128]) expect(Math.abs(fit.back[forward(ref)] - ref), `ref ${ref}`).toBeLessThanOrEqual(4)
    // Taken to the frame, values above the clip all show as 255.
    expect(fit.forward[200]).toBe(255)
    expect(Math.abs(fit.forward[64] - forward(64))).toBeLessThanOrEqual(3)
  })

  it('compares icons regardless of a per-channel scale and offset', () => {
    const icon = coarse(fromBase64((iconFile as IconFile).groups[0].sig))
    const lifted = icon.map((v) => Math.round(20 + 0.8 * v))
    expect(shiftedDistance(lifted, icon)).toBeLessThan(1)
    expect(distance(lifted, icon)).toBeGreaterThan(5)
  })
})

describe('HDR gain', () => {
  /** A panel of black and item background, as a frame with `lut` shows it. */
  const panel = (lut: (v: number) => number) => {
    const data = new Uint8ClampedArray(100 * 100 * 4)
    for (let k = 0; k < 100 * 100; k++) data.set([...(k % 10 ? [k % 4, (k >> 2) % 4, 28] : [0, 0, 0]).map(lut), 255], k * 4)
    return { width: 100, height: 100, data }
  }
  const area = { x: 0, y: 0, w: 100, h: 100 }

  it('reads the gain off the item background', () => {
    for (const gain of [2, 5.4, 8]) {
      const lut = throughGain(gain)
      const [first] = gainCandidates(panel((v) => lut[v]), area)
      expect(Math.abs(first / gain - 1)).toBeLessThan(0.05)
    }
  })

  it('leaves a raised black level to the general fit', () => {
    expect(gainCandidates(panel((v) => 16 + v * 1.6), area)).toEqual([])
  })

  it('undoes a gain below the clip, and keeps clipped white above it', () => {
    const there = throughGain(5.4)
    const back = undoGain(5.4)
    for (const v of [10, 40, 80, 110]) expect(Math.abs(back[there[v]] - v)).toBeLessThanOrEqual(2)
    expect(there[200]).toBe(255)
    expect(back[255]).toBeGreaterThan(back[249] + 40)
  })

  it('places a cell between two icons, whatever glow they share', () => {
    const [a, b] = [0, 1].map((i) => coarse(fromBase64((iconFile as IconFile).groups[i].sig)).map((v) => v >> 1))
    expect(between(a, a, b)).toBeCloseTo(0)
    expect(between(b, a, b)).toBeCloseTo(1)
  })
})
