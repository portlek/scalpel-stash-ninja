import { describe, expect, it } from 'vitest'
import { readRewards } from '../../src/ritual/rewards'
import type { Rgba } from '../../src/core/image'
import { digitTemplates, ritualIcons } from '../../src/data'
import { steadyReading } from '../../src/ritual/steady'
import { ritualFrame as frame } from '../support'

const icons = ritualIcons()

describe('steadyReading', () => {
  const read = (img: Rgba) => readRewards(img, icons, digitTemplates(img.height))
  const now = () => Promise.resolve()
  /** The window with the game from before it opened in rows `from` to `to` px. */
  const torn = (img: Rgba, from: number, to: number): Rgba => {
    const data = new Uint8ClampedArray(img.data)
    for (let y = from; y < to; y++) for (let x = 0; x < img.width; x++) data.set([(x * 7 + y * 3) % 50, (x * 5 + y) % 45, (x + y * 11) % 30, 255], (y * img.width + x) * 4)
    return { ...img, data }
  }
  const grabs = (frames: Rgba[]) => {
    let i = 0
    return async () => ({ img: frames[Math.min(i++, frames.length - 1)], scale: 1 })
  }

  it('reads again until a frame shows the whole window', async () => {
    const whole = await frame('favours-live-1440p.webp', 1440)
    const got = await steadyReading(grabs([torn(whole, 310, 490), whole]), read, now)
    expect(got?.tries).toBe(3)
    expect(got?.read?.rewards).toHaveLength(21)
    expect(got?.read?.rewards.every((r) => r.items.length)).toBe(true)
  })

  it('waits for a window that is still opening', async () => {
    const whole = await frame('favours-live-1440p.webp', 1440)
    const got = await steadyReading(grabs([torn(whole, 0, 1440), whole]), read, now)
    expect(got?.read?.rewards).toHaveLength(21)
  })

  it('does not keep looking at an item it does not know', async () => {
    const whole = await frame('favours-live-1440p.webp', 1440)
    const without = icons.filter((i) => i.items[0].name !== 'Nightwalker')
    const got = await steadyReading(grabs([whole]), (img) => readRewards(img, without, digitTemplates(img.height)), now)
    expect(got?.tries).toBe(3)
  })

  it('gives the best it got when nothing is ever whole, or no window is open', async () => {
    const whole = await frame('favours-live-1440p.webp', 1440)
    expect((await steadyReading(grabs([torn(whole, 310, 490)]), read, now))?.read?.rewards.length).toBeGreaterThan(5)
    expect((await steadyReading(grabs([torn(whole, 0, 1440)]), read, now))?.read).toBeNull()
    expect(await steadyReading(async () => null, read, now)).toBeNull()
  })
})
