/**
 * Builds src/data/layouts.json: the places of the special stash tabs' slots and
 * the items they are for, from the captures in testdata/. Run with
 * `npm run layouts` (vitest runs it, for the TypeScript imports of src/). Re-run
 * when a capture is added to PAGES.
 *
 * Where a page's slots are is read by eye off a capture (PAGES' `grid`); a
 * capture that shows an item in one says where it is to the px. Which item a slot
 * is for is told by the item in it, or in an empty one by the dim picture the
 * game draws of that item.
 *
 * An item found in two places of a page, or two items in one place, lie where
 * the player put them: such slots are for any item.
 */

import { writeFileSync } from 'node:fs'
import { it } from 'vitest'
import type { Box, Rgba } from '../src/core/image'
import { SIG, signature } from '../src/core/signature'
import { stashIcons } from '../src/data'
import { calibrate } from '../src/stash/calibrate'
import { findItems } from '../src/stash/detect'
import { type IconGroup, identify } from '../src/stash/identify'
import { dot, type Layout, shape, type Slot } from '../src/stash/layouts'
import { byTier, tierMarks } from '../src/stash/tier'
import { picture, stashFrame } from '../test/support'

interface Page {
  /** Captures of the page. `up`: in a tab outside of any folder, which lies
   *  this much higher. `skip`: rows (from, to) another league had otherwise. */
  files: { file: string; up?: number; skip?: [number, number] }[]
  /** Slots read by eye off users' screenshots that show prices over the icons
   *  (testdata/1047p/). They go before what the captures say. */
  more?: Slot[]
  /** Every slot of the page that holds one cell: [y, ...x]. */
  grid?: [y: number, ...xs: number[]][]
  /** The items its empty slots can be for. */
  of?: RegExp
  /** From this height down, items lie where the player puts them. */
  free?: number
}

/** `n` places from `from` on. */
const along = (from: number, n: number, step = 90) => Array.from({ length: n }, (_, i) => from + step * i)
const RUNES = [50, 131, 212, 329, 410, 491, 608, 689, 770]
const ESSENCES = [62, 135, 207, 284, 543, 615, 688, 764]
const RITUAL = [153, 233, 313, 430, 511, 592]

const PAGES: Record<string, Page> = {
  currency: {
    files: [{ file: 'currency-tab-live' }, { file: 'currency-tab-live-2' }, { file: 'currency-tab-hdr', up: 47 }, { file: '1047p/currency-256-colours.webp' }],
    grid: [[431, 365, 455], [962, 167, 248, 328]],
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
      // Empty in every picture; above them, any item can lie.
      [379, 972, null], [451, 972, null], [379, 567, null], [451, 567, null], [379, 648, null], [451, 648, null],
    ],
    grid: [...along(243, 9, 81).map((y): [number, ...number[]] => [y, ...ESSENCES]), [972, ...ESSENCES.slice(0, 4)]],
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
    grid: [[744, 681], [834, 185]],
  },
  'soul cores, before a 16th was added': { files: [{ file: 'soulcore-tab' }] },
  idols: { files: [{ file: 'idol-tab' }], grid: [[347, ...along(95, 8)], [455, ...along(185, 6)], [608, ...along(140, 7)], [761, ...along(140, 7)], [914, 320, 410, 500]] },
  runes: {
    files: [{ file: 'runes-tab-live-2' }, { file: 'runes-tab-hdr' }],
    grid: [
      [315, ...RUNES], [405, ...RUNES], [495, ...RUNES], [585, ...RUNES], [675, 189, 270, 351, 467, 548, 629],
      [783, 50, 140, 230, 320, 590, 680, 769], [873, ...along(50, 9)], [963, ...along(50, 9)],
    ],
  },
  'runes, before the Vision runes moved': { files: [{ file: 'runes-tab' }, { file: 'runes-tab-live' }] },
  'ancient runes': {
    files: [{ file: 'runes-tab-live-3' }, { file: 'runes-tab-inventory-live' }, { file: 'kalguur-tab-hdr' }],
    grid: [
      [316, ...along(50, 9)], [406, ...along(50, 6), 635, 725], [505, ...along(50, 9)], [595, ...along(50, 7)], [685, ...along(50, 9)],
      [775, ...along(50, 4)], [874, ...along(140, 7)], [964, ...along(50, 7), 770],
    ],
  },
  delirium: {
    files: [{ file: 'delirium-tab-hdr' }],
    more: [
      [572, 571, 'Concentrated Liquid Suffering'], [572, 773, 'Ancient Concentrated Liquid Suffering'],
      [223, 890, 'Potent Liquid Ferocity'], [316, 890, 'Potent Liquid Contempt'],
      [410, 530, null], [410, 620, null], [410, 710, null],
    ],
    grid: [
      [292, 357, 465], [382, 410], [481, 113, 203, 293, 527, 616, 707], [571, 158, 248, 572, 662], [683, 113, 203, 293, 527, 616, 707],
      [773, 158, 248, 572, 662], [890, 131, 223, 316, 500, 591, 684],
    ],
  },
  catalysts: { files: [{ file: 'breach-tab-hdr' }], grid: [[352, 365, 454], [629, ...along(184, 6)], [719, ...along(139, 7)], [836, ...along(184, 6)], [926, ...along(139, 7)]] },
  abyss: {
    files: [{ file: 'abyss-tab-hdr' }],
    more: [[496, 514, 'Ancient Jawbone'], [496, 690, 'Ancient Rib']],
    of: /^(Gnawed|Preserved|Ancient|Omen|Kulemak)/,
    grid: [[292, 408], [426, 408], [514, 321, 408, 496], [602, 277, 364, 453, 541], [690, 321, 409, 496], [779, 408], [910, ...along(101, 8, 88)]],
  },
  ritual: {
    files: [{ file: 'ritual-tab-hdr' }],
    of: /^(Omen|An Audience)/,
    grid: [[252, 275, 543], [386, 275, 469, 550], [504, ...RITUAL], [585, 191, 272, 429, 510, 591, 672], [702, 173, 253, 370, 451, 568, 649], [819, 173, 253], [955, ...RITUAL, 672]],
  },
  expedition: {
    files: [{ file: 'expedition-tab-hdr' }],
    grid: [[286, 230, 320, 410, 500, 590], [584, 276, 366, 546], [674, 276, 366, 456, 546], [772, ...along(141, 7)], [862, ...along(185, 6)], [961, ...along(275, 4)]],
  },
}

/** Two captures put a slot within this many px of each other. */
const SAME = 6

/** An empty slot's dim picture is an item's when they agree this much (-1 to
 *  1), and no item without a slot of its own agrees about as much. */
const DIM = { agree: 0.55, lead: 0.01 }

/** The pixels of a signature inside of an empty slot's frame. */
const INNER = Array.from({ length: SIG * SIG }, (_, k) => k).filter((k) => [k % SIG, Math.floor(k / SIG)].every((v) => v > 0 && v < SIG - 1))

/** A picture as a vector of length 1. */
function unit(sig: Uint8Array): Float32Array {
  const v = shape(sig, INNER)
  const length = Math.hypot(...v) || 1
  return v.map((x) => x / length)
}

interface Look {
  icon: IconGroup
  agree: number
  x: number
  y: number
}

/** How much the picture at `b` agrees with every icon, a few px around. */
function looks(img: Rgba, b: Box, shapes: { icon: IconGroup; v: Float32Array }[]): Look[] {
  const best = shapes.map(({ icon }): Look => ({ icon, agree: -1, x: b.x, y: b.y }))
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      const s = unit(signature(img, b.x + dx, b.y + dy, b.w, b.h))
      shapes.forEach(({ v }, i) => {
        const agree = dot(v, s)
        if (agree > best[i].agree) Object.assign(best[i], { agree, x: b.x + dx, y: b.y + dy })
      })
    }
  }
  return best
}

it('builds src/data/layouts.json', async () => {
  const icons = stashIcons()
  const without = process.env.WITHOUT?.split(',') ?? []
  const layouts: Layout[] = []
  const shapes = icons.filter((g) => g.w === 1 && g.h === 1).map((icon) => ({ icon, v: unit(icon.sig) }))
  for (const [name, { files, more = [], grid = [], of = /./, free = Infinity }] of Object.entries(PAGES)) {
    const only = process.env.PAGE
    if (only && only !== name) continue
    const frames: { img: Rgba; up: number }[] = []
    const slots: { x: number[]; y: number[]; names: Set<string> }[] = []
    let size = 0
    for (const { file, up = 0, skip } of files) {
      if (without.includes(file)) continue
      const img = file.includes('.') ? await picture(file) : await stashFrame(file, file.endsWith('hdr') ? 3440 : 2560)
      const k = 1440 / img.height
      // Prices drawn over the icons hide them from `looks`.
      if (k === 1) frames.push({ img, up })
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
    for (const [y, ...xs] of grid) {
      for (const x of xs) {
        if ([...slots.map((s): [number, number] => [s.x[0], s.y[0]]), ...more].every(([sx, sy]) => Math.abs(sx - x) > SAME || Math.abs(sy - y) > SAME)) slots.push({ x: [x], y: [y], names: new Set() })
      }
    }
    if (!slots.length) continue
    // The clearest first: each item has one slot, so the ones taken tell the rest apart.
    const near = (s: { x: number[]; y: number[] }, [x, y]: Slot) => Math.abs(x - s.x[0]) <= SAME && Math.abs(y - s.y[0]) <= SAME
    const taken = new Set([...slots.flatMap((s) => [...s.names]), ...more.map((m) => m[2])])
    const open = slots
      .filter((s) => !s.names.size && s.y[0] < free && !more.some((m) => near(s, m)))
      .map((slot) => ({
        slot,
        looks: frames
          .flatMap(({ img, up }) => looks(img, { x: Math.round(slot.x[0]), y: Math.round(slot.y[0]) - up, w: size, h: size }, shapes.filter(({ icon }) => icon.names.some((n) => of.test(n)))))
          .sort((a, b) => b.agree - a.agree),
      }))
    while (open.length) {
      const ranked = open.map(({ slot, looks }) => {
        const left = looks.filter((l) => l.icon.names.some((n) => !taken.has(n)))
        const next = left.find((l) => l.icon !== left[0].icon)
        return { slot, top: left[0], next, lead: left[0].agree < DIM.agree ? -1 : left[0].agree - (next?.agree ?? 0) }
      })
      const { slot, top, next, lead } = ranked.sort((a, b) => b.lead - a.lead)[0]
      open.splice(open.findIndex((o) => o.slot === slot), 1)
      console.log(`  ${slot.x[0].toFixed(0)},${slot.y[0].toFixed(0)} ${lead < DIM.lead ? 'NOT SURE ' : ''}${top.icon.names.join(' / ')} ${top.agree.toFixed(2)} (${next?.icon.names[0]} ${next?.agree.toFixed(2)})`)
      if (lead < DIM.lead || top.icon.names.length > 1) continue
      slot.names.add(top.icon.names[0])
      taken.add(top.icon.names[0])
    }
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
