/** Reading the item off its tooltip. */
import { expect, it } from 'vitest'
import { locate } from '../../src/souls/choices'
import { matchMod, tierLabel } from '../../src/souls/mods'
import { locateTooltip as locateNear, nearOf, tooltipItem } from '../../src/souls/tooltip'

const locateTooltip = (img: Parameters<typeof locateNear>[0], choices: Parameters<typeof nearOf>[0]) => locateNear(img, nearOf(choices))

it('tells the tiers of the exact helmet base', () => {
  const helmet = tooltipItem(' GRINNING MASK\n')!
  expect(helmet).toEqual({ baseType: 'Grinning Mask', rarity: 'Rare' })
  const critical = '15% increased Critical Damage Bonus'
  expect(tierLabel(matchMod(critical))).toBe('T1/T5')
  expect(tierLabel(matchMod(critical, helmet))).toBe('T1')
  // One letter may be misread, no more.
  expect(tooltipItem('Grinning Mosk')?.baseType).toBe('Grinning Mask')
  expect(tooltipItem('Grinming Mosk')).toBeNull()
})
it('requires a single rare header over aligned tooltip text, on either side of the Well', () => {
  const width = 1024,
    height = 560
  const data = new Uint8ClampedArray(width * height * 4)
  const frame = { width, height, data }
  function row(x: number, y: number, w: number, color: number[]) {
    for (let j = y; j < y + 12; j++)
      for (let i = x - w / 2; i < x + w / 2; i += 3) data.set([...color, 255], (j * width + i) * 4)
  }
  for (const y of [325, 405, 485]) row(510, y, 210, [156, 168, 115])
  const choices = locate(frame)!
  const gold = [246, 242, 146]
  row(796, 60, 156, gold)
  expect(locateTooltip(frame, choices)).toBeNull()
  row(796, 96, 72, [245, 245, 245])
  row(796, 119, 174, [151, 151, 230])
  expect(locateTooltip(frame, choices)?.rows.length).toBe(2)
  row(210, 40, 156, gold)
  row(210, 76, 72, [245, 245, 245])
  row(210, 99, 174, [151, 151, 230])
  expect(locateTooltip(frame, choices)).toBeNull()
})
