/** Keeping the item whose tooltip was read, for when its choices are seen. */
import { expect, it } from 'vitest'
import { Memory } from '../../src/souls/memory'
import { matchMod, sameAffix } from '../../src/souls/mods'
import { forKnown, onCoveredItem } from '../../src/souls/read'
import type { Covered } from '../../src/souls/find'
import { tooltipItem } from '../../src/souls/tooltip'

const staff = tooltipItem('Aegis Quarterstaff')!
const lines = ['87% increased Fire Damage 20% increased Ignite Magnitude', '+175 to Accuracy Rating', 'Adds 39 to 61 Fire Damage']

it('forgets after 90 seconds', () => {
  let now = 0
  const memory = new Memory(() => now)
  expect(memory.get()).toBeNull()
  memory.set(staff)
  now = 89_000
  expect(memory.get()).toBe(staff)
  now = 90_000
  expect(memory.get()).toBeNull()
})

it('is for the choices only when the item can have them', () => {
  expect(forKnown(lines, staff)).toEqual(sameAffix(lines.map((line) => matchMod(line, staff))))
  expect(forKnown(lines, tooltipItem('Chain Tiara')!)).toBeNull()
  // One that no item can have was misread: it says nothing.
  expect(forKnown([lines[0], 'unreadable', lines[2]], staff)?.mods[1]).toBeNull()
  expect(forKnown(['a', 'b', 'c'], staff)).toBeNull()
})

it('knows the cursor is on the item when its choices are cut short', () => {
  const line = { x: 560, y: 800, h: 16, x0: 500, x1: 620, y0: 792, y1: 807 }
  const covered = { left: [{ x: 560, y: 800, h: 16, lines: [line] }], pitch: 100 } as Covered
  expect(onCoveredItem({ x: 680, y: 600 }, covered)).toBe(true)
  expect(onCoveredItem({ x: 1800, y: 600 }, covered)).toBe(false)
  expect(onCoveredItem({ x: 680, y: 900 }, covered)).toBe(false)
})
