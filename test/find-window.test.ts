/** Telling the windows apart, on every picture in testdata/. */
import { readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { COLOR, svg } from '../src/core/draw'
import type { Rgba } from '../src/core/image'
import { applyCurve } from '../src/core/tone'
import { stashIcons } from '../src/data'
import { findWindow, look } from '../src/find-window'
import { asSharp, exchangeFrame, ritualFrame, runesFrame, SHIFTS, stashFrame, svgInput } from './support'

const icons = stashIcons()
const names = (dir: string) => readdirSync(`testdata/${dir}`).filter((f) => /\.(png|webp)$/.test(f))
const see = (img: Rgba, withInventory = true) => look({ img, scale: 1 }, icons, withInventory)
const bare = (f: string) => f.replace('.png', '')

describe('the open window', () => {
  // breach-tab-hdr is a tab without items.
  it.each(names('stash').filter((f) => f !== 'breach-tab-hdr.png'))('is the stash or the inventory in %s', async (f) => {
    expect(see(await stashFrame(bare(f))).found.window).toBe('stash')
  }, 30_000)

  it.each(names('ritual'))('is the Ritual window in %s', async (f) => {
    for (const height of [1440, 1080]) expect(see(await ritualFrame(f, height)).found.window).toBe('ritual')
  })

  it.each(names('runes'))('is the runes list in %s', async (f) => {
    expect(see(await runesFrame(bare(f))).found.window).toBe('runes')
  })

  it('is the Currency Exchange with its item list open', async () => {
    for (const height of [1440, 1080]) expect(see(await exchangeFrame('want-essences', height)).found.window).toBe('exchange')
  })

  it('is none in a tab without items', async () => {
    expect(see(await stashFrame('breach-tab-hdr')).found.window).toBeNull()
  })

  it.each(Object.keys(SHIFTS))('is told whatever the colours: %s', async (name) => {
    const shown = (img: Rgba) => see(applyCurve(img, SHIFTS[name])).found.window
    for (const f of ['currency-tab-live', 'regular-tab', 'essence-tab']) expect(shown(await stashFrame(f)), f).toBe('stash')
    for (const f of ['favours-live-1440p.webp', 'favours-4-1440p.png', 'favours-poor-1440p.png']) expect(shown(await ritualFrame(f, 1440)), f).toBe('ritual')
    for (const f of ['runeshape1', 'runeshape2-crop', 'runeshape7-crop']) expect(shown(await runesFrame(f)), f).toBe('runes')
  }, 60_000)

  it('takes a well-read stash for sure, without looking for the runes list', async () => {
    for (const f of ['regular-tab', 'currency-tab-live', 'essence-tab']) expect(see(await stashFrame(f)).sure).toBe(true)
  })

  it('is none on an empty screen', () => {
    expect(see({ width: 1920, height: 1080, data: new Uint8ClampedArray(1920 * 1080 * 4) }).found.window).toBeNull()
  })
})

/** `img` with the line that says what the plugin is doing (core/status.ts). */
async function underStatus(img: Rgba): Promise<Rgba> {
  const { width, height } = img
  const [w, h, y] = [420, 60, height * 0.012]
  const line =
    `<rect x="${(width - w) / 2}" y="${y}" width="${w}" height="${h}" rx="14" fill="${COLOR.panel}" stroke="${COLOR.border}"/>` +
    `<text x="${width / 2}" y="${y + 38}" text-anchor="middle" font-size="22" fill="${COLOR.text}">Looking for an open window…</text>`
  const data = await asSharp(img).composite([{ input: svgInput(svg(width, height, [line])) }]).raw().toBuffer()
  return { width, height, data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength) }
}

// It is about as navy as the background of the items.
describe('the plugin\'s own line at the top of a capture', () => {
  it('is not taken for a window', async () => {
    const empty = { width: 1920, height: 1080, data: new Uint8ClampedArray(1920 * 1080 * 4) }
    for (const img of [empty, await stashFrame('breach-tab-hdr')]) expect(see(await underStatus(img)).found.window).toBeNull()
  })

  it('changes nothing about the window that is open', async () => {
    const items = (img: Rgba) => {
      const { found } = see(img)
      return found.window === 'stash' ? found.panels.stash.items.length : found.window
    }
    const frames = [await stashFrame('currency-tab-live'), await stashFrame('currency-tab-hdr'), await ritualFrame('favours-live-1440p.webp', 1440), await runesFrame('runeshape1'), await exchangeFrame('want-essences')]
    for (const img of frames) expect(items(await underStatus(img))).toBe(items(img))
  }, 30_000)
})

describe('findWindow', () => {
  const black: Rgba = { width: 2560, height: 1440, data: new Uint8ClampedArray(2560 * 1440 * 4) }
  const find = (frames: Rgba[]) => {
    const left = [...frames]
    const next = async () => (left.length ? { img: left.shift()!, scale: 1 } : null)
    return findWindow({ next }, icons, true, null, () => Promise.resolve()).then((found) => ({ window: found?.window, left: left.length }))
  }

  it('waits for a window that is still opening', async () => {
    expect(await find([black, await ritualFrame('favours-1440p.png', 1440)])).toEqual({ window: 'ritual', left: 0 })
  })

  it('does not take a half-drawn Ritual window for a stash', async () => {
    const whole = await ritualFrame('favours-4-1440p.png', 1440)
    // The game from before the window opened, where its middle rows should be.
    const data = new Uint8ClampedArray(whole.data)
    data.fill(0, 550 * whole.width * 4, 800 * whole.width * 4)
    const torn = { ...whole, data }
    expect(see(torn).found.window).toBe('stash')
    expect(await find([torn, whole])).toEqual({ window: 'ritual', left: 0 })
  })

  it('takes one frame of a stash', async () => {
    const stash = await stashFrame('regular-tab')
    expect(await find([stash, stash])).toEqual({ window: 'stash', left: 1 })
  })

  it('says when nothing is open, and when there is no picture', async () => {
    expect((await find([black, black, black, black])).window).toBeNull()
    expect((await find([])).window).toBeUndefined()
  })
})
