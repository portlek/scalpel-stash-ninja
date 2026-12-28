import { describe, expect, it } from 'vitest'
import { roughMeasure } from '../../src/core/draw'
import { priceBook } from '../../src/core/prices'
import { bestFlip, flipText, marginText } from '../../src/exchange/flips'
import { bestFlips, type Item, renderFlips } from '../../src/exchange/render'

const entry = (name: string, chaosValue: number) => ({ name, category: 'currency', chaosValue }) as never
const book = priceBook([entry('Divine Orb', 350), entry('Exalted Orb', 1), entry('Chaos Orb', 17.5), entry('Essence of Horror', 410), entry('Essence of Ice', 5)], 2)
const pair = (currency: string, rate: number, volumePerHour = 50) => ({ currency, rate, volumePerHour })

describe('bestFlip', () => {
  it('buys where the item is cheapest and sells where it is dearest', () => {
    const f = bestFlip([pair('divine', 1.4, 420), pair('exalted', 280, 67), pair('chaos', 23, 1000)], book)!
    expect(flipText(f)).toBe('280 ex → 1.4 div')
    expect(marginText(f.margin)).toBe('+75%')
    expect(f.volume).toBe(67)
  })
  it('leaves out markets with next to no trades', () => {
    const f = bestFlip([pair('divine', 1.2), pair('exalted', 1, 0.1), pair('chaos', 20)], book)!
    expect(flipText(f)).toBe('20 c → 1.2 div')
    expect(bestFlip([pair('divine', 1.2), pair('exalted', 1, 0.1)], book)).toBeNull()
    expect(bestFlip([], book)).toBeNull()
  })
  it('knows only currencies it has a rate for', () => {
    expect(bestFlip([pair('vaal', 3), pair('exalted', 280)], book)).toBeNull()
  })
  it('shows small amounts with two digits', () => {
    expect(flipText(bestFlip([pair('divine', 0.0471), pair('exalted', 6.93)], book)!)).toBe('6.93 ex → 0.047 div')
  })
})

describe('renderFlips', () => {
  const item = (name: string, x: number, flip: Item['flip']): Item => ({
    tile: { box: { x, y: 200, w: 287, h: 54 }, text: name, end: { x: x + 180, y: 240 }, lines: 1 },
    match: book.find(name),
    flip,
  })
  const small = bestFlip([pair('divine', 0.03, 6), pair('exalted', 5, 6)], book)
  const large = bestFlip([pair('divine', 1.4, 400), pair('exalted', 280, 67)], book)
  const draw = (items: Item[]) => renderFlips(items, 2560, 1440, roughMeasure, { book, currency: 'auto', caption: 'Test' })

  it('lists first what brings in the most, not the largest margin', () => {
    expect(small!.margin).toBeGreaterThan(large!.margin)
    expect(bestFlips([item('Essence of Ice', 700, small), item('Essence of Horror', 1000, large)]).map((i) => i.match.name)).toEqual(['Essence of Horror', 'Essence of Ice'])
  })
  it('shows the price where there is no flip, and ? for an unknown name', () => {
    const svg = draw([item('Essence of Horror', 700, null), item('Something Else', 1000, null)])
    expect(svg).toContain('>1.17 div</text>')
    expect(svg).toContain('>?</text>')
    expect(svg).toContain('No exchange rates')
  })
  it('lists by profit or by volume when asked, and says so', () => {
    const items = [item('Essence of Horror', 1000, large), item('Essence of Ice', 700, small)]
    const names = (sort: 'best' | 'profit' | 'volume') => bestFlips(items, sort).map((i) => i.match.name)
    expect(names('profit')).toEqual(['Essence of Ice', 'Essence of Horror'])
    expect(names('volume')).toEqual(['Essence of Horror', 'Essence of Ice'])
    expect(draw(items)).toContain('By profit × volume')
    const svg = renderFlips(items, 2560, 1440, roughMeasure, { book, currency: 'auto', caption: 'Test', sort: 'volume' })
    expect(svg).toContain('By volume.')
    expect(svg.match(/data-sort="\w+"/g)).toEqual(['data-sort="profit"', 'data-sort="volume"'])
  })
  it('says what to buy and sell for, and what is left of it', () => {
    const svg = draw([item('Essence of Horror', 700, large)])
    for (const text of ['Buy for', 'Sell for', 'Per item', 'Volume', '67 div/h', '+75%', '+210 ex']) expect(svg).toContain(`>${text}</text>`)
  })
  it('keeps the list beside a window in the middle of the screen', () => {
    // Its tiles from 975 to 1855 px, as at 1440p.
    const items = [item('Essence of Ice', 975, small), item('Essence of Horror', 1568, large)]
    const box = /data-summary="1" x="(\d+)" y="\d+" width="(\d+)"/.exec(draw(items))!
    expect(Number(box[1])).toBeGreaterThanOrEqual(1855)
    expect(Number(box[1]) + Number(box[2])).toBeLessThanOrEqual(2560)
  })
  it('says that the rates are still coming', () => {
    expect(draw([item('Essence of Horror', 700, undefined)])).toContain('Looking up the rates')
  })
})
