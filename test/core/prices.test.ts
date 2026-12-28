import type { PriceEntry } from '@scalpelpoe/plugin-sdk'
import { describe, expect, it } from 'vitest'
import { convert, formatAmount, formatValue, priceBook } from '../../src/core/prices'
import { prices } from '../support'

const entry = (name: string, category: string, chaosValue: number, variant?: string): PriceEntry => ({ name, category, chaosValue, ...(variant && { variant }) })

describe('priceBook', () => {
  const book = priceBook(
    [
      entry('Divine Orb', 'currency', 500),
      entry('Chaos Orb', 'currency', 100),
      entry('Exalted Orb', 'currency', 1),
      entry('Verisium', 'verisium', 0.04),
      entry('Verisium', 'other', 9),
      entry('Mjölner', 'unique-weapons', 59, 'Torment Club'),
      entry('Mjölner', 'unique-weapons', 602, 'Runemastered Torment Club'),
    ],
    2,
  )

  it('values PoE2 items in exalted orbs and knows the divine and chaos rates', () => {
    expect(book.base).toBe('exalted')
    expect(book.rates).toEqual({ exalted: 1, divine: 500, chaos: 100 })
    expect(book.value('Verisium')).toBe(0.04)
    expect(book.value({ name: 'Verisium' })).toBe(0.04)
    expect(book.value('Mirror of Kalandra')).toBeNull()
  })
  it('keeps the bases of a unique apart', () => {
    expect(book.value({ name: 'Mjölner', base: 'Torment Club' })).toBe(59)
    expect(book.value({ name: 'Mjölner', base: 'Runemastered Torment Club' })).toBe(602)
    expect(book.value({ name: 'Mjölner' })).toBeNull()
  })
  it('gives a range for something that can be several items', () => {
    const items = [{ name: 'Mjölner', base: 'Torment Club' }, { name: 'Mjölner', base: 'Runemastered Torment Club' }, { name: 'Nothing' }]
    expect(book.range(items)).toEqual({ min: 59, max: 602 })
    expect(book.range([{ name: 'Nothing' }])).toBeNull()
  })
  it('shows divines from one divine up in auto', () => {
    expect(convert(book, 250, 'auto')).toEqual({ amount: 250, unit: 'exalted' })
    expect(convert(book, 1000, 'auto')).toEqual({ amount: 2, unit: 'divine' })
    expect(convert(book, 50, 'chaos')).toEqual({ amount: 0.5, unit: 'chaos' })
    expect(formatValue(book, 602, 'auto')).toBe('1.2 div')
  })
  it('falls back to the base currency without a rate', () => {
    const bare = priceBook([entry('Foo Bar', 'runes', 3)], 2)
    expect(convert(bare, 3, 'divine')).toEqual({ amount: 3, unit: 'exalted' })
  })
})

describe('finding a misread name', () => {
  const book = priceBook(prices('runes/prices.json'), 2)
  it('finds exact and misread names', () => {
    expect(book.find("Blacksmith's Whetstone")?.name).toBe("Blacksmith's Whetstone")
    expect(book.find('Blacksmiths Whetstane')?.name).toBe("Blacksmith's Whetstone")
    expect(book.find("Arcanist's Etcner")?.name).toBe("Arcanist's Etcher")
  })
  it('never swaps a level', () => {
    expect(book.find('Thaumaturgic Flux (Level 19)')?.name).toBe('Thaumaturgic Flux (Level 19)')
    expect(book.find('Thaumaturgic Flux (Level 99)')).toBeNull()
  })
  it('rejects unknown names', () => {
    expect(book.find('Hello World')).toBeNull()
  })
  it('never shows the price of a similar item', () => {
    // In game 2026-12-17: the first has no price on poe.ninja, the second has.
    expect(book.find('Greater Charging Rune')?.name).toBe('Greater Charging Rune')
    expect(book.find('Lesser Charging Rune')).toBeNull()
    expect(book.find('Greater Rebirth Rune')).toBeNull()
  })
  it('reads through the OCR slips seen in game', () => {
    expect(book.find('Sagawal’s Rune of the Sky')?.name).toBe("Saqawal's Rune of the Sky")
    expect(book.find('Ln Courtesan Mannan’s Rune of Cruelty')?.name).toBe("Courtesan Mannan's Rune of Cruelty")
    expect(book.find('Wardine Rune of Hollowing')?.name).toBe('Warding Rune of Hollowing')
    expect(book.find('x Thrud’s Might')?.name).toBe("Thrud's Might")
  })
})

describe('formatAmount', () => {
  it('rounds to a readable length', () => {
    expect([1234, 123.4, 34.94, 12.34, 5, 0.5, 0.4249, 0.001].map(formatAmount)).toEqual(['1.2k', '123', '34.9', '12.3', '5', '0.5', '0.42', '<0.01'])
  })
})
