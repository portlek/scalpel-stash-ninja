/**
 * Builds src/data/layouts.json: the places of the special stash tabs' slots and
 * the items they are for, from the captures in testdata/. Run with
 * `npm run layouts` (vitest runs it, for the TypeScript imports of src/). Re-run
 * when a capture is added to PAGES: a slot is known once a capture shows an item
 * in it.
 *
 * An item found in two places of a page, or two items in one place, lie where
 * the player put them: such slots are for any item.
 */

import { writeFileSync } from 'node:fs'
import { it } from 'vitest'
import { stashIcons } from '../src/data'
import { calibrate } from '../src/stash/calibrate'
import { findItems } from '../src/stash/detect'
import { identify } from '../src/stash/identify'
import type { Layout, Slot } from '../src/stash/layouts'
import { byTier, tierMarks } from '../src/stash/tier'
import { picture, stashFrame } from '../test/support'

interface Page {
  /** Captures of the page. `up`: in a tab outside of any folder, which lies
   *  this much higher. `skip`: rows (from, to) another league had otherwise. */
  files: { file: string; up?: number; skip?: [number, number] }[]
  /** Slots read by eye off users' screenshots that show prices over the icons
   *  (testdata/1047p/). They go before what the captures say. */
  more?: Slot[]
  /** From this height down, items lie where the player puts them. */
  free?: number
}

const PAGES: Record<string, Page> = {
  currency: {
    files: [{ file: 'currency-tab-live' }, { file: 'currency-tab-live-2' }, { file: 'currency-tab-hdr', up: 47 }, { file: '1047p/currency-256-colours.webp' }],
    free: 870,
  },
  essences: {
    files: [{ file: 'essence-tab' }, { file: 'essence-tab-hdr' }],
    more: [
      [133, 243, 'Essence of the Body'], [543, 243, 'Lesser Essence of Command'],
      [62, 324, 'Lesser Essence of the Mind'], [543, 324, 'Lesser Essence of Abrasion'], [615, 324, 'Essence of Abrasion'],
      [615, 567, 'Essence of Alacrity'], [763, 567, 'Perfect Essence of Alacrity'],
      [379, 729, 'Essence of Hysteria'], [451, 729, 'Essence of Horror'], [62, 810, 'Lesser Essence of Electricity'],
      [379, 810, 'Essence of Delirium'], [451, 810, 'Essence of Insanity'], [62, 891, 'Lesser Essence of Grounding'],
      [379, 891, 'Essence of the Abyss'], [451, 891, 'Essence of the Breach'],
    ],
  },
  'soul cores': {
    files: [{ file: 'soulcore-tab', skip: [400, 440] }],
    more: [
      [96, 420, 'Soul Core of Xopec'], [186, 420, 'Soul Core of Quipolatl'], [276, 420, 'Soul Core of Ticaba'], [366, 420, 'Soul Core of Atmohua'],
      // The last one's item is on no list of the trade site yet.
      [456, 420, 'Soul Core of Cholotl'], [546, 420, 'Soul Core of Zantipi'], [636, 420, 'Soul Core of Azcapa'], [726, 420, null],
      [366, 537, "Topotante's Soul Core of Dampening"], [591, 627, "Xipocado's Soul Core of Dominion"], [681, 627, "Citaqualotl's Soul Core of Foulness"],
      [141, 744, "Jiquani's Soul Core of Automation"], [411, 744, "Jiquani's Soul Core of Rallying"],
      [546, 834, "Jiquani's Soul Core of Squalls"], [636, 834, "Jiquani's Soul Core of Thundering"],
      [365, 952, "Atziri's Soul Core of Vitality"], [545, 952, "Atziri's Soul Core of Inoculation"],
    ],
  },
  'soul cores, before a 16th was added': { files: [{ file: 'soulcore-tab' }] },
  idols: { files: [{ file: 'idol-tab' }] },
  runes: { files: [{ file: 'runes-tab-live-2' }, { file: 'runes-tab-hdr' }] },
  'runes, before the Vision runes moved': { files: [{ file: 'runes-tab' }, { file: 'runes-tab-live' }] },
  'ancient runes': { files: [{ file: 'runes-tab-live-3' }, { file: 'runes-tab-inventory-live' }, { file: 'kalguur-tab-hdr' }] },
}

/** Two captures put a slot within this many px of each other. */
const SAME = 6

it('builds src/data/layouts.json', async () => {
  const icons = stashIcons()
  const without = process.env.WITHOUT?.split(',') ?? []
  const layouts: Layout[] = []
  for (const [name, { files, more = [], free = Infinity }] of Object.entries(PAGES)) {
    const slots: { x: number[]; y: number[]; names: Set<string> }[] = []
    let size = 0
    for (const { file, up = 0, skip } of files) {
      if (without.includes(file)) continue
      const img = file.includes('.') ? await picture(file) : await stashFrame(file, file.endsWith('hdr') ? 3440 : 2560)
      const k = 1440 / img.height
      const cal = calibrate(img, icons, undefined, (frame, navy) => findItems(frame, undefined, navy, []))
      const { items, cell } = cal.cells
      size ||= cell
      for (const box of items) {
        const id = identify(cal.picture, box, cell, cal.icons)
        if (!id.group) continue
        const names = byTier(id.group.names, id.group.names.length > 1 ? tierMarks(cal.img, id.at, cal.white) : 0)
        const at = { x: id.at.x * k, y: id.at.y * k + up }
        if (skip && at.y > skip[0] && at.y < skip[1]) continue
        let slot = slots.find((s) => Math.abs(s.x[0] - at.x) <= SAME && Math.abs(s.y[0] - at.y) <= SAME)
        if (!slot) slots.push((slot = { x: [], y: [], names: new Set() }))
        slot.x.push(at.x)
        slot.y.push(at.y)
        // Several items share the icon: another capture, or nobody, can tell.
        if (names.length === 1) slot.names.add(names[0])
      }
    }
    if (!slots.length) continue
    const places = new Map<string, number>()
    for (const s of slots) for (const n of s.names) places.set(n, (places.get(n) ?? 0) + 1)
    const mean = (v: number[]) => Math.round(v.reduce((a, b) => a + b, 0) / v.length)
    const seen = slots.map((s): Slot => {
      const [only, ...others] = s.names
      return [mean(s.x), mean(s.y), only && !others.length && places.get(only) === 1 && mean(s.y) < free ? only : null]
    })
    const list = [...more, ...seen.filter((s) => !more.some((m) => Math.abs(m[0] - s[0]) <= SAME && Math.abs(m[1] - s[1]) <= SAME))]
    list.sort((a, b) => a[1] - b[1] || a[0] - b[0])
    layouts.push({ name, size, slots: list })
    console.log(`${name}: ${list.length} slots, ${list.filter((s) => !s[2]).length} for any item, icons ${size} px`)
  }
  const text = layouts.map((l) => `  { "name": ${JSON.stringify(l.name)}, "size": ${l.size}, "slots": [\n${l.slots.map((s) => `    ${JSON.stringify(s)}`).join(',\n')}\n  ] }`)
  writeFileSync(process.env.OUT ?? 'src/data/layouts.json', `{\n  "note": "Generated by scripts/build-layouts.ts from the captures in testdata/. Do not edit.",\n  "layouts": [\n${text.join(',\n')}\n  ]\n}\n`)
}, 300_000)
