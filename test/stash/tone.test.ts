import { describe, expect, it } from 'vitest'
import type { Rgba } from '../../src/core/image'
import { applyCurve } from '../../src/core/tone'
import { stashIcons } from '../../src/data'
import { identify } from '../../src/stash/identify'
import { findPanels } from '../../src/stash/panels'
import { SHIFTS, stashFrame } from '../support'

/** The recognised items by place, in cells. */
function named(img: Rgba) {
  const { stash, picture, icons } = findPanels(img, stashIcons(), true)
  return new Map(stash.items.flatMap((b) => {
    const { group } = identify(picture, b, stash.cell, icons)
    return group ? [[`${Math.round((b.x + b.w / 2) / 20)},${Math.round((b.y + b.h / 2) / 20)}`, group.names[0]]] : []
  }))
}

describe('the stash, whatever the colours', () => {
  it.each(Object.keys(SHIFTS).flatMap((shift) => ['regular-tab', 'currency-tab-live', 'essence-tab'].map((f) => [shift, f])))('%s: %s', async (shift, file) => {
    const img = await stashFrame(file)
    const right = named(img)
    expect(named(applyCurve(img, SHIFTS[shift])).size).toBeGreaterThanOrEqual(0.85 * right.size)
  }, 60_000)
})
