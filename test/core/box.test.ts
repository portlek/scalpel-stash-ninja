import { describe, expect, it } from 'vitest'
import { type BoxSpec, captionOf, drawBox, money } from '../../src/core/box'
import { roughMeasure } from '../../src/core/draw'
import { priceBook } from '../../src/core/prices'

const entry = (name: string, chaosValue: number) => ({ name, category: 'currency', chaosValue }) as never
const book = priceBook([entry('Divine Orb', 350), entry('Exalted Orb', 1)], 2)
const NAME = 'Omen of Sinistral Crystallisation'
const spec: BoxSpec = {
  caption: captionOf('Test', book),
  sections: [
    {
      title: 'Deferred',
      total: money(book, 700, 'auto'),
      rows: [{ cells: [{ runs: money(book, 700, 'auto'), right: true }, { runs: [NAME], flex: true }], marks: [{ x: 1, y: 2, w: 3, h: 4 }], share: 1 }],
    },
  ],
}
const draw = (more: object = {}) => {
  let size = { w: 0, h: 0 }
  const svg = drawBox(spec, (w, h) => ((size = { w, h }), { x: 10, y: 20 }), { size: 16, measure: roughMeasure, icons: {}, ...more })
  return { svg, ...size }
}

describe('drawBox', () => {
  it('names the unit of every amount', () => {
    const { svg } = draw()
    expect(svg).toContain('Test · 1 div = 350 ex')
    expect(svg.match(/>div<\/text>/g)).toHaveLength(2)
  })
  it('takes smaller letters before it cuts a name', () => {
    const { w } = draw()
    const small = draw({ maxWidth: w - 20, minSize: 12 })
    expect(small.svg).toContain(NAME)
    expect(small.w).toBeLessThanOrEqual(w - 20)
    const cut = draw({ maxWidth: w - 100, minSize: 16 })
    expect(cut.svg).not.toContain(NAME)
    expect(cut.svg).toContain('…')
    expect(cut.w).toBeLessThanOrEqual(w - 100)
  })
  it('lets hovering know its place, its rows and what they stand for', () => {
    const { svg, w, h } = draw()
    expect(svg).toContain(`data-summary="1" x="10" y="20" width="${w}" height="${h}"`)
    expect(svg).toContain('data-row="0"')
    expect(svg).toContain('data-highlight="0" style="display:none"')
  })
  it('is dragged by its band once all is there, without what the rows stand for', () => {
    const { svg } = draw()
    expect(svg).toContain('data-grip="1"')
    expect(svg.indexOf('data-highlight')).toBeLessThan(svg.indexOf('data-panel'))
    expect(drawBox({ ...spec, busy: 'Pricing…' }, () => ({ x: 0, y: 0 }), { size: 16, measure: roughMeasure, icons: {} })).not.toContain('data-grip')
  })
  it('says that more is to come, and turns an arrow meanwhile', () => {
    expect(draw().svg).not.toContain('data-busy')
    const svg = drawBox({ ...spec, busy: 'Pricing… 3 of 9' }, () => ({ x: 0, y: 0 }), { size: 16, measure: roughMeasure, icons: {} })
    expect(svg).toContain('Pricing… 3 of 9')
    expect(svg).toContain('data-busy="1"')
    expect(svg).not.toContain('1 div = 350 ex')
  })
  it('names the columns above the rows, when there are any', () => {
    const [section] = spec.sections
    const box = (rows: typeof section.rows) =>
      drawBox({ ...spec, sections: [{ ...section, columns: ['Worth of the whole stack', 'Item'], rows }] }, () => ({ x: 0, y: 0 }), { size: 16, measure: roughMeasure, icons: {} })
    expect(box(section.rows)).toContain('>Worth of the whole stack</text>')
    expect(box(section.rows)).toContain('>Item</text>')
    expect(box([])).not.toContain('>Item</text>')
  })
})
