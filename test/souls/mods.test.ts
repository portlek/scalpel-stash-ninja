/** Telling modifiers and their tiers. */
import { describe, expect, it } from 'vitest'
import { kindOf, likelyKind, matchChoices, matchMod, partsOf, rangeLabels, sameAffix, tierLabel } from '../../src/souls/mods'

const bow = { baseType: 'Bleak Crossbow', itemLevel: 81 }
const helmet = { baseType: 'Chain Tiara', itemLevel: 80 }
describe('Well tiers', () => {
  it('uses both ends of a roll even where trade averages overlap', () => {
    for (let low = 1; low <= 15; low++) {
      for (let high = 219; high <= 275; high++) {
        const mod = matchMod('Adds ' + low + ' to ' + high + ' Lightning Damage', bow)
        expect(mod?.tiers).toEqual([2])
      }
    }
    expect(matchMod('Adds 1 to 283 Lightning Damage', bow)?.tiers).toEqual([1])
    expect(matchMod('Adds 15 to 279 Lightning Damage', bow)).toBeNull()
    expect(matchMod('Adds 16 to 273 Lightning Damage', bow)).toBeNull()
  })
  it('preserves fixed distances in a wrapped Abyss modifier', () => {
    const text = 'PROJECTILES DEAL 100% INCREASED DAMAGE WITH HITS\nAGAINST ENEMIES WITHIN 2M'
    expect(matchMod(text, bow)).toMatchObject({ id: 'stat_2468595624', rolls: [100], tiers: [1] })
    expect(matchMod(text.replace('2M', '9M'), bow)).toBeNull()
  })
  it('separates quiver and crossbow rolls of the same Abyss modifier', () => {
    const quiver = { baseType: 'Blunt Quiver', itemLevel: 81 }
    const text = 'Projectiles deal 26% increased Damage with Hits against Enemies within 2m'
    expect(matchMod(text, quiver)?.tiers).toEqual([1])
    expect(matchMod(text, bow)).toBeNull()
    expect(matchMod(text.replace('26%', '98%'), quiver)).toBeNull()
  })
  it('handles plus signs and modifiers with no variable roll', () => {
    expect(matchMod('Grenade Skills have +1 Cooldown Use', bow)?.tiers).toEqual([1])
    expect(matchMod('Grenade Skills have +2 Cooldown Use', bow)).toBeNull()
    expect(matchMod('Attacks Chain an additional time', bow)).toMatchObject({ tiers: [1], rolls: [] })
  })
  it('resolves the two reference items', () => {
    expect(matchMod('Adds 17 to 28 Physical Damage', bow)?.tiers).toEqual([5])
    expect(matchMod('14% increased Rarity of Items found', helmet)?.tiers).toEqual([2])
    expect(matchMod('3.4 Life Regeneration per second', helmet)?.tiers).toEqual([6])
    expect(matchMod('20% increased effect of Arcane Surge on you', helmet)?.tiers).toEqual([1])
  })
  it('keeps ambiguity and rejects wrong bases, impossible levels and broken text', () => {
    expect(tierLabel(matchMod('15% increased Rarity of Items found', helmet))).toBe('T1/T2')
    expect(matchMod('Adds 15 to 273 Lightning Damage', helmet)).toBeNull()
    expect(matchMod('Adds 15 to 273 Lightning Damage', { ...bow, itemLevel: 70 })).toBeNull()
    expect(matchMod('3.4 Liie Regeneration per second', helmet)).toBeNull()
    expect(matchMod('Adds 15 to 273 Lightning Damage', { ...bow, baseType: 'Unknown' })).toBeNull()
    expect(tierLabel(null)).toBe('T?')
  })
})

describe('modifiers of several lines', () => {
  const staff = { baseType: 'Aegis Quarterstaff', itemLevel: 0 }
  const fire = '87% INCREASED FIRE DAMAGE 20% INCREASED IGNITE MAGNITUDE'
  it('are one modifier, with the rolls and a stat of each line', () => {
    const mod = matchMod(fire, staff)!
    expect(tierLabel(mod)).toBe('T1')
    expect(partsOf(mod).map((m) => [m.id, ...m.rolls])).toEqual([['stat_3962278098', 87], ['stat_3791899485', 20]])
    expect(matchMod('20% increased Ignite Magnitude 87% increased Fire Damage', staff)?.tiers).toEqual([1])
    expect(matchMod(fire, helmet)).toBeNull()
    expect(matchMod(fire.replace('20%', '30%'), staff)).toBeNull()
  })
  it('take the tier in which all rolls fit', () => {
    expect(matchMod('60% increased Physical Damage +130 to Accuracy Rating', staff)?.tiers).toEqual([3])
    expect(matchMod('60% increased Physical Damage +180 to Accuracy Rating', staff)).toBeNull()
  })
  it('keep a fixed line', () => {
    const mod = matchMod('120% increased Physical Damage 15% reduced Attack Speed', { baseType: 'Aberrant Sledge', itemLevel: 0 })!
    expect(partsOf(mod)[1]).toMatchObject({ text: '15% reduced Attack Speed', rolls: [] })
  })
  it('do not lend their ranges to a single line', () => {
    expect(matchMod('+175 to Accuracy Rating', staff)?.tiers).toEqual([4])
  })
  it('tell the kind of item, and so the tiers of the other choices', () => {
    expect(matchChoices([fire, '+175 to Accuracy Rating', 'Adds 39 to 61 Fire Damage']).map(tierLabel)).toEqual(['T1', 'T4', 'T5'])
    expect(matchChoices(['unreadable', '14% increased Rarity of Items found', 'unreadable'])[0]).toBeNull()
  })
})

describe('rolls that are not one tier of one stat', () => {
  it('show all tiers that fit', () => {
    expect(tierLabel(matchMod('15% increased Rarity of Items found', helmet))).toBe('T1/T2')
    expect(tierLabel(matchMod('105 to maximum Mana'))).toBe('T1/T2/T3/T4/T5/T8')
  })
  it('have their tier where the trade site has two stats of that wording', () => {
    const crit = '25% increased Critical Hit Chance'
    expect(matchMod(crit, { baseType: 'Aegis Quarterstaff', itemLevel: 0 })).toMatchObject({ id: 'stat_2375316951', tiers: [expect.any(Number)] })
    expect(matchMod(crit, { baseType: 'Amber Amulet', itemLevel: 0 })?.id).toBe('stat_587431675')
    const spell = matchMod('20% more Spell Damage', { baseType: 'Acrid Wand', itemLevel: 0 })
    expect(spell?.tiers.length).toBeGreaterThan(0)
    expect(spell?.id).toBe('') // which of three stats is not known
  })
})

describe('the ranges of the tiers', () => {
  const on = (baseType: string) => (line: string) => rangeLabels(matchMod(line, { baseType, itemLevel: 0 }))
  const staff = on('Aegis Quarterstaff')
  it('are said for each number of the line', () => {
    expect(staff('Adds 39 to 61 Fire Damage')).toEqual(['min 36–49 · max 54–74'])
    expect(staff('+175 to Accuracy Rating')).toEqual(['168–236'])
    expect(staff('87% increased Fire Damage 20% increased Ignite Magnitude')).toEqual(['86–99 · 14–23'])
  })
  it('have the tier before them where more than one fits', () => {
    const both = on('Chain Tiara')('15% increased Rarity of Items found')
    expect(both.map((t) => t.slice(0, 3))).toEqual(['T1 ', 'T2 '])
  })
  it('say the kind of item where kinds have other ranges for one tier', () => {
    const line = '15% increased Mana Cost Efficiency of Channelling Skills'
    expect(rangeLabels(matchChoices(['Leeches 8% of Physical Damage as Mana', line, 'Gain 71 Life per enemy killed'])[1])).toEqual(['T1 10–20 (Two-Handed Sword)', 'T1 7–15 (One-Handed Sword)'])
    expect(on('Molten Shortsword')(line)).toEqual(['7–15'])
  })
  it('are a unique\'s too, and none where nothing is rolled', () => {
    expect(rangeLabels(matchMod('3% increased Attack Speed', { baseType: 'Diamond', name: 'Heart of the Well', rarity: 'Unique', itemLevel: 0 }))).toEqual(['2–3'])
    expect(rangeLabels(matchMod('Attacks Chain an additional time', bow))).toEqual([])
    expect(rangeLabels(null)).toEqual([])
  })
})

it('knows the choices of a live sword', () => {
  const sword = { baseType: 'Molten Shortsword', itemLevel: 0 }
  const lines = ['Leeches 8% of Physical Damage as Life', '15% increased Mana Cost Efficiency of Channelling Skills', 'Gain 71 Life per enemy killed']
  expect(lines.map((line) => tierLabel(matchMod(line, sword)))).toEqual(['T2', 'T1', 'T1'])
})

describe('prefix or suffix', () => {
  const on = (baseType: string, lines: string[]) => sameAffix(lines.map((line) => matchMod(line, { baseType, itemLevel: 0 })))
  it('is the same for all choices, which leaves out the tiers of the other', () => {
    const rarity = '14% increased Rarity of Items found'
    // It can be either, with other ranges.
    expect(rangeLabels(matchMod(rarity, helmet))).toHaveLength(2)
    const { affix, mods } = on('Chain Tiara', [rarity, '3.4 Life Regeneration per second', '20% increased effect of Arcane Surge on you'])
    expect(affix).toBe('s')
    expect(rangeLabels(mods[0])).toHaveLength(1)
  })
  it('is not said where it is not known', () => {
    expect(on('Chain Tiara', ['14% increased Rarity of Items found'])).toMatchObject({ affix: null, mods: [{ tiers: [2] }] })
    expect(sameAffix([null, null, null]).affix).toBeNull()
    // Never so in the game: one was misread, and nothing is left out.
    expect(on('Aegis Quarterstaff', ['Adds 39 to 61 Fire Damage', 'Gain 71 Life per enemy killed']).affix).toBeNull()
  })
})

it('says the kind of item, known or the only one that fits', () => {
  expect(kindOf('Molten Shortsword')).toBe('One-Handed Sword')
  expect(kindOf('Diamond')).toBe('Jewel')
  expect(kindOf('Nothing')).toBeNull()
  expect(likelyKind(['87% increased Fire Damage 20% increased Ignite Magnitude', 'unreadable', '+175 to Accuracy Rating'])).toBe('Quarterstaff')
  // One-handed or two-handed.
  expect(likelyKind(['15% increased Mana Cost Efficiency of Channelling Skills'])).toBeNull()
  expect(likelyKind(['a', 'b', 'c'])).toBeNull()
})
