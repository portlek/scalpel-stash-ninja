import { expect, it } from 'vitest'
import { roughMeasure } from '../../src/core/draw'
import { priceBook } from '../../src/core/prices'
import { DEFAULT_CONFIG } from '../../src/settings'
import { type StashItem, summarize } from '../../src/stash/analyze'
import { renderPrices } from '../../src/stash/render'
import { prices } from '../support'

const item = (status: StashItem['status'], x: number) => ({ box: { x, y: 0, w: 60, h: 60 }, status, names: [], count: 1, each: null, total: null }) as unknown as StashItem

it('marks what was not recognised or has no price, unless turned off', () => {
  const items = [item('unknown', 0), item('unpriced', 70)]
  const draw = (showUnknown: boolean) =>
    renderPrices([{ panel: 'stash', items, summary: summarize(items), cell: 60 }], 400, 300, roughMeasure, {
      book: priceBook(prices('prices.json'), 2), currency: 'auto', minLabel: 0, showUnknown, showSummary: false, caption: '', panelRight: 200,
    })
  expect(DEFAULT_CONFIG.showUnknown).toBe(true)
  expect(draw(true)).toContain('>?</text>')
  expect(draw(true)).toContain('>–</text>')
  expect(draw(false)).not.toContain('</text>')
})

it('draws the box where it was dragged to, for the stash and the inventory alone', () => {
  const items = [item('unknown', 0)]
  const at = (panel: 'stash' | 'inventory') =>
    /data-summary="1" x="(\d+)" y="(\d+)"/
      .exec(
        renderPrices([{ panel, items, summary: summarize(items), cell: 60 }], 2560, 1440, roughMeasure, {
          book: priceBook(prices('prices.json'), 2), currency: 'auto', minLabel: 0, showUnknown: true, showSummary: true, caption: '', panelRight: 900,
          spots: { stash: { x: 0.5, y: 0.5 } },
        }),
      )
      ?.slice(1)
  expect(at('stash')).toEqual(['1280', '720'])
  expect(at('inventory')).not.toEqual(['1280', '720'])
})
