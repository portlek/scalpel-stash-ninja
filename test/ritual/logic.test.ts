import type { PriceEntry } from '@scalpelpoe/plugin-sdk'
import { describe, expect, it } from 'vitest'
import { priceBook } from '../../src/core/prices'
import { parseRitualFilter } from '../../src/ritual/filter'
import { label } from '../../src/ritual/label'
import type { Reward } from '../../src/ritual/rewards'
import { summarize } from '../../src/ritual/summary'

const entry = (name: string, chaosValue: number, more: Partial<PriceEntry> = {}): PriceEntry => ({ name, category: 'ritual', chaosValue, ...more })

const book = priceBook(
  [
    entry('Divine Orb', 300, { category: 'currency' }),
    entry('Exalted Orb', 1, { category: 'currency' }),
    entry('Omen of Light', 50),
    entry('Mjölner', 59, { category: 'unique-weapons', variant: 'Torment Club' }),
    entry('Mjölner', 602, { category: 'unique-weapons', variant: 'Runemastered Torment Club' }),
  ],
  2,
)

describe('parseRitualFilter', () => {
  it('reads the setting, with Windows line ends too', () => {
    expect(parseRitualFilter('[UI]\r\napply_item_filter_to_ritual=true\r\nx=1')).toBe('on')
    expect(parseRitualFilter('\uFEFF[UI]\napply_item_filter_to_ritual=false\n')).toBe('off')
  })
  it('is unknown without the line, or with another value', () => {
    expect(parseRitualFilter('[UI]\nitem_filter=abc')).toBe('unknown')
    expect(parseRitualFilter('my_apply_item_filter_to_ritual=true')).toBe('unknown')
    expect(parseRitualFilter('apply_item_filter_to_ritual=\nother=true')).toBe('unknown')
  })
})

describe('label', () => {
  const at = (items: { name: string; base?: string }[], count = 1) => label({ items, count, each: false }, book, 'auto')
  it('prices the stack', () => {
    expect(at([{ name: 'Omen of Light' }], 3)).toEqual({ text: '150 ex', kind: 'text' })
    expect(at([{ name: 'Omen of Light' }], 6)).toEqual({ text: '1 div', kind: 'rich' })
  })
  it('shows a range when the bases of a unique differ in price', () => {
    expect(at([{ name: 'Mjölner', base: 'Torment Club' }, { name: 'Mjölner', base: 'Runemastered Torment Club' }])).toEqual({ text: '59 ex–2.01 div', kind: 'guess' })
  })
  it('says when the price is for one of a stack', () => {
    expect(label({ items: [{ name: 'Omen of Light' }], count: 1, each: true }, book, 'auto').text).toBe('50 ex each')
  })
  it('takes a reward that can also be an unpriced item for the priced one', () => {
    expect(at([{ name: 'Omen of Light' }, { name: 'Nothing' }]).text).toBe('50 ex')
  })
  it('tells unpriced and unrecognised rewards apart', () => {
    expect(at([{ name: 'Nothing' }]).text).toBe('–')
    expect(at([]).text).toBe('?')
  })
})

describe('summarize', () => {
  const reward = (names: string[], more: Partial<Reward> = {}): Reward => ({
    box: { x: 0, y: 0, w: 1, h: 1 },
    ...{ col: 0, row: 0, w: 1, h: 1, unique: false, grey: false, deferred: false, count: 1, each: false, matches: [] },
    items: names.map((name) => ({ name })),
    ...more,
  })
  it('adds up equal rewards and lists the most valuable first', () => {
    const s = summarize([reward(['Exalted Orb'], { count: 5 }), reward(['Omen of Light']), reward(['Omen of Light']), reward(['Divine Orb'], { grey: true })], book)
    expect(s.rows.map((r) => [r.name, r.count, r.value])).toEqual([['Divine Orb', 1, 300], ['Omen of Light', 2, 100], ['Exalted Orb', 5, 5]])
    expect(s).toMatchObject({ total: 405 })
  })
  it('lists a reward by its priced items, and says when their prices differ', () => {
    const s = summarize([reward(['Omen of Light', 'Nothing']), reward(['Divine Orb', 'Exalted Orb'])], book)
    expect(s.rows.map((r) => [r.name, r.value, r.guess])).toEqual([['Omen of Light', 50, false], ['Divine Orb / Exalted Orb', 1, true]])
  })
  it('counts what has no price or was not recognised', () => {
    expect(summarize([reward(['Nothing']), reward([])], book)).toMatchObject({ total: 0, unpriced: 1, unknown: 1, rows: [] })
  })
})
