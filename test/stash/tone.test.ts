import { describe, expect, it } from 'vitest'
import type { Rgba } from '../../src/core/image'
import type { Shift } from '../../src/core/shift'
import { applyCurve } from '../../src/core/tone'
import { stashIcons } from '../../src/data'
import { identify } from '../../src/stash/identify'
import { findPanels } from '../../src/stash/panels'
import { SHIFTS, stashFrame } from '../support'

/** The recognised items by place, in cells. */
function named(img: Rgba, shift: Shift | null = null) {
  const { stash, picture, icons } = findPanels(img, stashIcons(), true, shift)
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

describe('a shift found before', () => {
  const found = async (shift: string) => findPanels(applyCurve(await stashFrame('runes-tab-live'), SHIFTS[shift]), stashIcons(), true).shift

  it.each(['HDR 3x', 'HDR 5.4x', 'dark'])('reads another tab as well as a search does: %s', async (shift) => {
    const known = await found(shift)
    expect(known).toBeDefined()
    const img = applyCurve(await stashFrame('currency-tab-live'), SHIFTS[shift])
    expect(findPanels(img, stashIcons(), true, known).note).toMatch(/^colours as last time/)
    const quick = named({ ...img }, known)
    // It may recognise more: a curve fitted on another tab knows more colours.
    for (const [place, name] of named({ ...img })) expect(quick.get(place), place).toBe(name)
  }, 30_000)

  it('is not used once the display shows something else', async () => {
    const known = { gain: 5.4 }
    const img = await stashFrame('currency-tab-live')
    expect(findPanels(img, stashIcons(), true, known).note).toBe('')
    const other = applyCurve(img, SHIFTS['HDR 2x'])
    expect(findPanels(other, stashIcons(), true, known).note).not.toMatch(/^colours as last time/)
    expect(named({ ...other }, known)).toEqual(named({ ...other }))
  }, 30_000)
})
