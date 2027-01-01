/** The uniques the Well of Souls takes. */
import { expect, it } from 'vitest'
import uniques from '../../src/data/well-uniques.json'
import { matchMod, partsOf, possibleUnique, tierLabel } from '../../src/souls/mods'
import { tooltipItem } from '../../src/souls/tooltip'

const heart = { name: 'Heart of the Well', baseType: 'Diamond', rarity: 'Unique' } as const
const grip = { name: 'Grip of Kulemak', baseType: 'Abyssal Signet', rarity: 'Unique' } as const
const lines = [
  '3% increased Attack Speed',
  'Recover 2% of maximum Life on Kill',
  'Add 10% of maximum Energy Shield to your Ailment Threshold',
]

it('recognizes the orange Heart header and requires both the name and base', () => {
  expect(tooltipItem('DIAMOND', 'HEART OF THE WELL')).toEqual(heart)
  expect(tooltipItem('DIAMOND', 'Another Jewel')).toBeNull()
  expect(tooltipItem('ABYSSAL SIGNET', 'HEART OF THE WELL')).toBeNull()
  expect(tooltipItem('ABYSSAL SIGNET', 'Grip of Kulemak')).toEqual(grip)
})
it('shows Heart rolls against their own caps and rejects out-of-range and unrelated choices', () => {
  expect(lines.map((s) => tierLabel(matchMod(s, heart)))).toEqual(['3/3', '2/2', '10/10'])
  expect(matchMod('4% increased Attack Speed', heart)).toBeNull()
  expect(matchMod(lines[2], grip)).toBeNull()
})
it('requires three compatible choices to suggest a unique', () => {
  expect(possibleUnique(lines)?.name).toBe(heart.name)
  expect(possibleUnique(lines.slice(0, 2))).toBeNull()
  expect(possibleUnique([...lines.slice(0, 2), '5% increased Strength'])).toBeNull()
})
it('reads both lines of a hybrid Grip choice, and keeps constants literal', () => {
  expect(partsOf(matchMod('6% increased Strength Gain 12% of Damage as Extra Fire Damage', grip)!).map((m) => m.rolls)).toEqual([[6], [12]])
  expect(tierLabel(matchMod('Gain 12% of Damage as Extra Fire Damage 5% increased Strength', grip))).toBe('12/12 · 5/6')
  expect(matchMod('+22 to Spirit while you have at least 201 Strength', grip)).toBeNull()
  expect(matchMod('+22 to Spirit while you have at least 200 Strength', grip)?.rolls).toEqual([22])
  expect(tierLabel(matchMod('+1 to Maximum Frenzy Charges', grip))).toBe('Fixed')
})
it('recognizes the two staff bases, granted skills, and conquered passives', () => {
  const staff = tooltipItem('Ravenous Staff', 'The Unborn Lich')!
  const watcher = tooltipItem('Rotwood Oar', 'The Watcher in the Dark')!
  const hate = tooltipItem('Timeless Jewel', 'Undying Hate')!
  expect(matchMod('Grants Skill: Level 20 His Grave Command', staff)).toBeTruthy()
  expect(matchMod('Grants Skill: His Grave Command', watcher)).toBeNull()
  expect(tierLabel(matchMod('Allies in your Presence Regenerate 31.5 Life per second', watcher))).toBe('31.5/33')
  expect(tierLabel(matchMod('Conquered Attribute Passive Skills also grant +7 to Strength', hate))).toBe('7/8')
})
it('can read both ends of every choice', () => {
  for (const [name, { base, mods }] of Object.entries(uniques)) {
    const item = tooltipItem(base, name)!
    expect(item.name).toBe(name)
    for (const parts of mods) {
      for (const end of [0, 1]) {
        const text = parts.map((p) => ('range' in p && p.range ? p.text.replace('#', String(p.range[end])) : p.text)).join(' ')
        expect(matchMod(text, item), text).toBeTruthy()
      }
    }
  }
})
