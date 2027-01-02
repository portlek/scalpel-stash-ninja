/** The special tabs whose slots are known (src/data/layouts.json). */
import { describe, expect, it } from 'vitest'
import { applyCurve } from '../../src/core/tone'
import { stashIcons } from '../../src/data'
import layoutFile from '../../src/data/layouts.json'
import type { Identified } from '../../src/stash/identify'
import { bySlot, confirmed } from '../../src/stash/layouts'
import { findPanels } from '../../src/stash/panels'
import { picture, placed, SHIFTS, stashFrame } from '../support'

const icons = stashIcons()
const icon = (name: string) => icons.find((g) => g.names.includes(name))!

/** A cell whose nearest icons are these, at these distances. */
function seen(...ranked: [string, number][]): Identified {
  const list = ranked.map(([name, d]) => ({ g: icon(name), d }))
  return { group: null, best: list[0].d, second: list[1]?.d ?? Infinity, apart: 1, nearest: list[0].g, at: { x: 0, y: 0, w: 69, h: 69 }, ranked: list }
}

describe('what a slot is for', () => {
  it('settles between lookalikes, and the tier', () => {
    expect(bySlot(seen(['Greater Mind Rune', 23], ['Greater Body Rune', 24]), 'Greater Mind Rune')?.names).toEqual(['Greater Mind Rune'])
    expect(bySlot(seen(['Greater Mind Rune', 23], ['Greater Body Rune', 24]), 'Greater Body Rune')?.names).toEqual(['Greater Body Rune'])
    expect(bySlot(seen(['Chaos Orb', 12], ['Regal Orb', 40]), 'Perfect Chaos Orb')?.names).toEqual(['Perfect Chaos Orb'])
  })

  it('does not make an item of another picture', () => {
    expect(bySlot(seen(['Chaos Orb', 12], ['Regal Orb', 40]), 'Regal Orb')).toBeNull()
    expect(bySlot(seen(['Chaos Orb', 12], ['Regal Orb', 40]), 'Divine Orb')).toBeNull()
    expect(bySlot(seen(['Chaos Orb', 60], ['Regal Orb', 70]), 'Chaos Orb')).toBeNull()
  })

  it('counts only where most slots agree', () => {
    const right = { holds: 'Chaos Orb', id: { ...seen(['Chaos Orb', 12]), group: icon('Chaos Orb') } }
    const other = { holds: 'Divine Orb', id: { ...seen(['Chaos Orb', 12]), group: icon('Chaos Orb') } }
    expect(confirmed([right, right, other])).toBe(true)
    expect(confirmed([right, other, other])).toBe(false)
    expect(confirmed([])).toBe(false)
  })
})

describe('the slots of a known tab', () => {
  const held = (p: ReturnType<typeof findPanels>) => p.stash.items.filter((b) => b.holds).length

  it('are where a controller shows them, too', async () => {
    const img = placed(await picture('controller/currency-tab.webp'), [3440, 1440, 740, 100])
    const p = findPanels(img, icons, true)
    expect(p.ui).toBe('controller')
    expect([held(p), p.stash.items.length]).toEqual([23, 23])
  })

  it('follow a league that moved a row of them', async () => {
    // The user's soul core tab has 8 slots in its second row, 7 a league before.
    const p = findPanels(await picture('1047p/soul-cores-priced.webp'), icons, false)
    const row = p.stash.items.filter((b) => Math.abs(b.y - 305) < 5)
    expect(row.map((b) => Math.round((b.x - 69) / 65.3))).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(p.stash.items.length).toBe(41)
  })

  it('are not filled by the pictures of empty ones in a dark frame', async () => {
    for (const tab of ['runes-tab-live', 'essence-tab']) {
      const img = await stashFrame(tab)
      expect(findPanels(applyCurve(img, SHIFTS.dark), icons, false).stash.items.length, tab).toBe(findPanels(img, icons, false).stash.items.length)
    }
  }, 30_000)

  it('hold glowing items in a frame that makes their background next to black', async () => {
    // A user's Atziri's Soul Cores had no box: their glow reddens what shows of the background.
    for (const tab of ['soulcore-tab', 'runes-tab-live-2', 'runes-tab-live']) {
      const img = await stashFrame(tab)
      expect(findPanels(applyCurve(img, SHIFTS['high gamma']), icons, false).stash.items.length, tab).toBe(findPanels(img, icons, false).stash.items.length)
    }
  }, 30_000)

  it('include the empty ones of a capture', () => {
    const slots = (name: string) => layoutFile.layouts.find((l) => l.name === name)!.slots.length
    expect(['runes', 'ancient runes', 'idols', 'delirium', 'catalysts', 'ritual', 'expedition', 'abyss'].map(slots)).toEqual([67, 61, 31, 32, 28, 32, 29, 21])
  })

  it('are not seen in a normal tab', async () => {
    expect(held(findPanels(await stashFrame('regular-tab-live'), icons, false))).toBe(0)
  })
})
