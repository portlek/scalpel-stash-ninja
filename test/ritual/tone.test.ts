import { describe, expect, it } from 'vitest'
import type { Rgba } from '../../src/core/image'
import { applyCurve } from '../../src/core/tone'
import { digitTemplates, ritualIcons } from '../../src/data'
import type { Reading } from '../../src/ritual/rewards'
import { RitualReader } from '../../src/ritual/tone'
import { ritualFrame, SHIFTS } from '../support'

const read = (img: Rgba, reader = new RitualReader(ritualIcons())) => reader.read(img, digitTemplates(img.height))

/** The recognised rewards by place on screen. */
const named = (r: Reading | null) =>
  new Map(r?.rewards.filter((x) => x.items.length).map((x) => [`${Math.round((x.box.x - 408) / 70.17)},${Math.round((x.box.y - 355) / 70.17)}`, x.items.map((i) => i.name).sort().join(' / ')]))

describe('the Ritual window, whatever the colours', () => {
  const files = ['favours-live-1440p.webp', 'favours-4-1440p.png', 'favours-poor-1440p.png', 'favours-live-4-1440p.webp', 'favours-live-2-1440p.webp']
  it.each(Object.keys(SHIFTS).flatMap((shift) => files.map((f) => [shift, f])))('%s: %s', async (shift, file) => {
    const img = await ritualFrame(file, 1440)
    const right = named(read(img))
    const got = named(read(applyCurve(img, SHIFTS[shift])))
    // What is recognised is right: a wrong price is worse than none.
    for (const [place, name] of got) expect(name, place).toBe(right.get(place))
    expect(got.size).toBeGreaterThanOrEqual((shift.startsWith('HDR') ? 0.85 : 0.75) * right.size)
  }, 30_000)

  it('starts with what worked last', async () => {
    const reader = new RitualReader(ritualIcons())
    const hdr = applyCurve(await ritualFrame('favours-live-1440p.webp', 1440), SHIFTS['HDR 5.4x'])
    expect(named(read(hdr, reader)).size).toBeGreaterThan(18)
    expect(reader.note).toMatch(/times as bright/)
    // No search left in this press.
    reader.read(hdr, digitTemplates(1440))
    reader.read(hdr, digitTemplates(1440))
    expect(named(read(hdr, reader)).size).toBeGreaterThan(18)
  }, 30_000)

  it('starts with the gain another window found, and drops a wrong one', async () => {
    const reader = new RitualReader(ritualIcons())
    const img = await ritualFrame('favours-live-1440p.webp', 1440)
    const right = named(read(img))
    reader.start(5.4)
    expect(named(read(applyCurve(img, SHIFTS['HDR 5.4x']), reader)).size).toBe(right.size)
    expect(reader.gain).toBe(5.4)
    reader.start(5.4)
    expect(named(read(img, reader))).toEqual(right)
    expect(reader.note).toBe('')
  }, 30_000)
})
