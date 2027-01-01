/**
 * Reads the saved stash tabs as other displays and captures would show them,
 * and counts the items that come out right. The pictures are changed in ways
 * users reported or that lie between those: it finds what breaks before a user
 * does, and says whether a change helps everywhere or only where it was tried.
 */
import { appendFileSync, readFileSync } from 'node:fs'
import sharp from 'sharp'
import { expect, it } from 'vitest'
import type { Rgba } from '../../src/core/image'
import { priceBook } from '../../src/core/prices'
import { applyCurve } from '../../src/core/tone'
import { digitTemplates, stashIcons } from '../../src/data'
import { analyze } from '../../src/stash/analyze'
import { findPanels } from '../../src/stash/panels'
import { asSharp, prices, SHIFTS, stashFrame } from '../support'

/** The items of each tab at 1440p: the middle of the cell, and the name. */
type Truth = Record<string, [x: number, y: number, name: string][]>
const truth = JSON.parse(readFileSync('testdata/robust.json', 'utf-8')) as Truth

const rgba = (data: Buffer, width: number, height: number): Rgba => ({ width, height, data: new Uint8ClampedArray(data) })

async function resized(img: Rgba, height: number, kernel: 'lanczos3' | 'mitchell' | 'linear'): Promise<Rgba> {
  const width = Math.round((img.width * height) / img.height)
  return rgba(await asSharp(img).resize({ width, height, kernel: kernel as never, fit: 'fill' }).raw().toBuffer(), width, height)
}

/** `img` moved by part of a px, each px a mix of two, as some captures are. */
function between(img: Rgba, by: number): Rgba {
  const data = img.data.slice()
  for (let o = 0; o < data.length - 4; o++) data[o] = img.data[o] * (1 - by) + img.data[o + 4] * by
  return { ...img, data }
}

const jpeg = async (img: Rgba, quality: number) => {
  const file = await asSharp(img).removeAlpha().jpeg({ quality }).toBuffer()
  return rgba(await sharp(file).ensureAlpha().raw().toBuffer(), img.width, img.height)
}

const DISPLAYS: Record<string, (img: Rgba) => Promise<Rgba>> = {
  '1440p': async (img) => img,
  '1440p half a px off': async (img) => between(img, 0.5),
  '1600p': (img) => resized(img, 1600, 'lanczos3'),
  '1200p': (img) => resized(img, 1200, 'mitchell'),
  '1080p': (img) => resized(img, 1080, 'mitchell'),
  '1080p sharp': (img) => resized(img, 1080, 'lanczos3'),
  '1080p half a px off': async (img) => between(await resized(img, 1080, 'lanczos3'), 0.5),
  '1057p': (img) => resized(img, 1057, 'mitchell'),
  '1047p': (img) => resized(img, 1047, 'mitchell'),
  '900p': (img) => resized(img, 900, 'lanczos3'),
  '768p': (img) => resized(img, 768, 'lanczos3'),
  '1440p compressed': (img) => jpeg(img, 70),
  ...Object.fromEntries(Object.entries(SHIFTS).map(([name, curve]) => [`1440p ${name}`, async (img: Rgba) => applyCurve(img, curve)])),
  '1080p HDR 3x': async (img) => applyCurve(await resized(img, 1080, 'lanczos3'), SHIFTS['HDR 3x']),
  '1080p dark': async (img) => applyCurve(await resized(img, 1080, 'lanczos3'), SHIFTS.dark),
  '1080p low gamma': async (img) => applyCurve(await resized(img, 1080, 'lanczos3'), SHIFTS['low gamma']),
}

const icons = stashIcons()
const book = priceBook(prices('prices.json'), 2)

/** Scores `tab` on every display. `floor`: the share that must come out right. */
export function score(tab: string, floor: number): void {
  it(tab, async () => {
    const want = truth[tab]
    const full = await stashFrame(tab)
    let right = 0
    let wrong = 0
    let all = 0
    let made = 0
    for (const [display, change] of Object.entries(DISPLAYS)) {
      const img = await change(full)
      const p = findPanels(img, icons, false)
      const { items } = await analyze(p.img, { boxes: p.stash.items, cell: p.stash.cell }, p.icons, book, p.white, digitTemplates(img.height), p.picture)
      const k = img.height / 1440
      const off: string[] = []
      for (const [x, y, name] of want) {
        const it = items.find(({ box: b }) => x * k > b.x && x * k < b.x + b.w && y * k > b.y && y * k < b.y + b.h)
        const got = it?.names.join(' / ') ?? 'no box'
        if (got !== name) off.push(`${name} -> ${got || '?'}`)
        if (got !== name && it?.names.length) wrong++
      }
      // Priced though nothing is there: the worst mistake.
      const up = items.filter(({ names, box: b }) => names.length && !want.some(([x, y]) => x * k > b.x && x * k < b.x + b.w && y * k > b.y && y * k < b.y + b.h))
      made += up.length
      for (const u of up) off.push(`nothing -> ${u.names.join(' / ')}`)
      all += want.length
      const ok = want.length - off.length + up.length
      right += ok
      appendFileSync('test-output/robust.log', `${tab}\t${display}\t${ok}/${want.length}\t${items.length - want.length} more\t${off.slice(0, 6).join('; ')}\n`)
    }
    console.log(`${tab}: ${((100 * right) / all).toFixed(1)}% right, ${wrong} under another name, ${made} made up, of ${all}`)
    expect(made).toBe(0)
    expect(right / all).toBeGreaterThanOrEqual(floor)
  })
}
