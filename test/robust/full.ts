/**
 * The special tabs with an item in every slot, as no capture shows them: each
 * slot of a capture is filled with its item's bundled icon and a stack size in
 * the game's digits, at several sizes of the game's font.
 */
import { appendFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import type { Rgba } from '../../src/core/image'
import { priceBook } from '../../src/core/prices'
import { FINE, ITEM_BG } from '../../src/core/signature'
import { applyCurve } from '../../src/core/tone'
import { digitSet, digitTemplates, stashIcons } from '../../src/data'
import layoutFile from '../../src/data/layouts.json'
import { analyze } from '../../src/stash/analyze'
import { calibrate } from '../../src/stash/calibrate'
import type { Layout } from '../../src/stash/layouts'
import { findPanels } from '../../src/stash/panels'
import { asSharp, prices, SHIFTS, stashFrame } from '../support'
import { between, resized } from './displays'

/** A capture of each page. */
const PAGES: Record<string, string> = {
  currency: 'currency-tab-live-2',
  essences: 'essence-tab',
  runes: 'runes-tab-live-2',
  'ancient runes': 'runes-tab-live-3',
  idols: 'idol-tab',
  delirium: 'delirium-tab-hdr',
  catalysts: 'breach-tab-hdr',
  abyss: 'abyss-tab-hdr',
  ritual: 'ritual-tab-hdr',
  expedition: 'expedition-tab-hdr',
}

/** How large the game draws the stack sizes, against the captures. */
const FONTS = [0.85, 1, 1.2, 1.4]

const DISPLAYS: Record<string, (img: Rgba) => Promise<Rgba>> = {
  '1440p': async (img) => img,
  '1047p half a px off': async (img) => between(await resized(img, 1047, 'mitchell'), 0.5),
  '1080p HDR 3x': async (img) => applyCurve(await resized(img, 1080, 'lanczos3'), SHIFTS['HDR 3x']),
}

const icons = stashIcons()
const book = priceBook(prices('prices.json'), 2)
const COUNTS = [1, 20, 3, 46, 851, 9, 17, 108, 32, 2615, 5, 94, 78, 6, 263, 40]

/** `img` with `a` of `colour` at (x, y). */
function blend(img: Rgba, x: number, y: number, colour: number, a: number) {
  const o = (y * img.width + x) * 4
  for (let ch = 0; ch < 3; ch++) img.data[o + ch] = img.data[o + ch] * (1 - a) + colour * a
}

/** Writes `count` into the slot at (x, y), as large as `font` says. */
export function write(img: Rgba, count: number, x: number, y: number, font: number) {
  // The bolder digits, of screenshots, come first.
  const digits = digitSet.templates.slice(0, 10)
  let left = x + 7
  for (const ch of String(count)) {
    const t = digits.find((d) => d.digit === Number(ch))!
    // Strokes' edges are stored at half of what they are (scripts/build-digits.ts).
    const ink = t.ink.map((v) => (v < 0.5 ? 2 * v : v))
    const w = Math.round(t.w * font)
    const h = Math.round(t.h * font)
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const sx = Math.max(0, Math.min(t.w - 1.001, ((i + 0.5) * t.w) / w - 0.5))
        const sy = Math.max(0, Math.min(t.h - 1.001, ((j + 0.5) * t.h) / h - 0.5))
        const [x0, y0, fx, fy] = [Math.floor(sx), Math.floor(sy), sx % 1, sy % 1]
        const at = (v: number[]) => {
          const p = (a: number, b: number) => v[Math.min(t.h - 1, b) * t.w + Math.min(t.w - 1, a)]
          return (p(x0, y0) * (1 - fx) + p(x0 + 1, y0) * fx) * (1 - fy) + (p(x0, y0 + 1) * (1 - fx) + p(x0 + 1, y0 + 1) * fx) * fy
        }
        blend(img, left + i, y + 5 + j, 0, Math.min(1, at(t.ring)))
        blend(img, left + i, y + 5 + j, 240, Math.min(1, at(ink)))
      }
    }
    left += Math.round((t.w - 3) * font)
  }
}

/** The capture `file` with every slot of `layout` filled. */
async function filled(layout: Layout, file: string, font: number) {
  const shot = await stashFrame(file, file.endsWith('hdr') ? 3440 : 2560)
  const img = file.endsWith('hdr') ? calibrate(shot, icons).img : { ...shot, data: shot.data.slice() }
  const want: { x: number; y: number; name: string; count: number }[] = []
  for (const [i, [x, y, holds]] of layout.slots.entries()) {
    const icon = holds && icons.find((g) => g.names.includes(holds))
    if (!icon) continue
    const size = layout.size
    const fine = { width: FINE, height: FINE, data: new Uint8ClampedArray(FINE * FINE * 4).fill(255) }
    for (let k = 0; k < FINE * FINE; k++) fine.data.set(icon.fine.subarray(k * 3, k * 3 + 3), k * 4)
    const big = await asSharp(fine).resize({ width: size, height: size, kernel: 'cubic' }).raw().toBuffer()
    for (let j = -1; j <= size; j++) {
      for (let k = -1; k <= size; k++) {
        const o = ((y + j) * img.width + x + k) * 4
        const s = (Math.max(0, Math.min(size - 1, j)) * size + Math.max(0, Math.min(size - 1, k))) * 4
        const inner = j >= 0 && k >= 0 && j < size && k < size
        for (let ch = 0; ch < 3; ch++) img.data[o + ch] = inner ? big[s + ch] : ITEM_BG[ch]
      }
    }
    const count = COUNTS[i % COUNTS.length]
    write(img, count, x, y, font)
    want.push({ x: x + size / 2, y: y + size / 2, name: holds, count })
  }
  return { img, want }
}

/** Scores a tab filled up. `floor`: the share of items, and of their stack
 *  sizes, that must come out right. */
export function scoreFull(name: string, floor: { items: number; counts: number }): void {
  it.each(FONTS)(`${name}, font %s`, async (font) => {
    const layout = (layoutFile.layouts as Layout[]).find((l) => l.name === name)!
    const { img: full, want } = await filled(layout, PAGES[name], font)
    let right = 0
    let counted = 0
    let all = 0
    for (const [display, change] of Object.entries(DISPLAYS)) {
      const img = await change(full)
      const p = findPanels(img, icons, false)
      const { items } = await analyze(p.img, { boxes: p.stash.items, cell: p.stash.cell }, p.icons, book, p.white, digitTemplates(img.height), p.picture)
      const k = img.height / 1440
      const off: string[] = []
      let ok = 0
      let n = 0
      for (const { x, y, name: item, count } of want) {
        const it = items.find(({ box: b }) => x * k > b.x && x * k < b.x + b.w && y * k > b.y && y * k < b.y + b.h)
        if (it?.names.includes(item)) ok++
        else off.push(`${item} -> ${it ? it.names.join(' / ') || '?' : 'no box'}`)
        if (it?.count === count) n++
        else if (it?.names.length) off.push(`${count} -> ${it.count}`)
      }
      right += ok
      counted += n
      all += want.length
      appendFileSync('test-output/robust.log', `full ${name}\tfont ${font}\t${display}\t${ok} items, ${n} sizes of ${want.length}\t${off.slice(0, 8).join('; ')}\n`)
    }
    expect(right / all, 'items').toBeGreaterThanOrEqual(floor.items)
    expect(counted / all, 'stack sizes').toBeGreaterThanOrEqual(floor.counts)
  })
}
