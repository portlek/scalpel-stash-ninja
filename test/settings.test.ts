import { expect, it } from 'vitest'
import { cleanConfig, DEFAULT_CONFIG } from '../src/settings'

it('falls back to defaults for missing or invalid values', () => {
  expect(cleanConfig({})).toEqual(DEFAULT_CONFIG)
  expect(cleanConfig({ currency: 'mirror', minLabel: -1, showUnknown: 'yes', showUnit: 1, flipSort: 'name' })).toEqual(DEFAULT_CONFIG)
  const own = { currency: 'divine', dismissOnClick: true, minLabel: 5, showUnknown: true, showSummary: false, inventory: false, showUnit: false, highlightBest: false, flipSort: 'volume' }
  expect(cleanConfig(own)).toEqual(own)
})
