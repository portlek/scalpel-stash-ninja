/**
 * Greater and Perfect orbs in a window 1047 px tall, where a bar of the tier
 * mark is one bright px wide: a user's screenshot, and as a capture that is off
 * by part of a px shows it. The Perfect ones once passed for the base orb
 * there, or were not recognised.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import type { Rgba } from '../../src/core/image'
import { priceBook } from '../../src/core/prices'
import { digitTemplates, stashIcons } from '../../src/data'
import { analyze, locate } from '../../src/stash/analyze'
import { picture, placed, prices } from '../support'

const W = 2079
const H = 1047
const icons = stashIcons()
const book = priceBook(prices('prices.json'), 2)

let frame: Rgba
beforeAll(async () => {
  frame = placed(await picture('tiers/regular-tab-1047p.webp'), [W, H, 0, 0])
})

/** `img` moved left by `by` of a px, each px a mix of two. */
function moved(img: Rgba, by: number): Rgba {
  const data = img.data.slice()
  for (let o = 0; o < data.length - 4; o++) data[o] = img.data[o] * (1 - by) + img.data[o + 4] * by
  return { ...img, data }
}

describe('tier marks at 1047p', () => {
  it.each([0, 0.25, 0.5, 0.75])('are read with the frame off by %f px', async (by) => {
    const img = moved(frame, by)
    const { items } = await analyze(img, locate(img), icons, book, async () => '', 255, digitTemplates(H))
    const orbs = items.filter((i) => /Regal|Exalted|Chaos/.test(i.nearest))
    expect(orbs.map((i) => i.names.join(' / '))).toEqual([
      'Chaos Orb',
      'Regal Orb',
      'Perfect Regal Orb',
      'Exalted Orb',
      'Perfect Exalted Orb',
      'Exalted Orb',
      'Greater Chaos Orb',
      'Perfect Chaos Orb',
      'Exalted Orb',
    ])
    // Close matches: the dark box behind the mark does not count against them.
    for (const i of orbs) expect(i.best, i.names[0]).toBeLessThan(16)
  }, 60_000)
})
