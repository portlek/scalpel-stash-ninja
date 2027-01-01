/** Draws a label beside each choice of the Well of Souls: its tier, its roll
 *  and what the tier can roll, as SVG in frame px. */

import { grip, handle, movable, shaped } from '../core/box'
import { COLOR, esc, FONT, type Measure, outline, svg } from '../core/draw'
import { HOVER } from '../core/hover'
import { type Home, inventoryEdge, mount, placeAt, type Spot, windowEdges } from '../core/spot'
import type { Choice } from './choices'
import { type Mod, partsOf, rangeLabels, tierLabel } from './mods'

export interface SoulsView {
  /** The frame's size in px. */
  width: number
  height: number
  /** The item, above the labels, and small print below its name. */
  title: string
  caption?: string | null
  /** Below the title: the kind of item. */
  kind?: string | null
  /** Said after the title: what the choices are. */
  affix?: string | null
  measure: Measure
  /** Where the labels were dragged to. */
  spot?: Spot
}

/** Half the panel's width, as a part of the distance between two choices. */
const PANEL = 3.35

/** More ranges than this are not shown: they come from not knowing the item. */
const MOST_RANGES = 6

/** The best there is: the first tier, or the highest roll of a unique. */
function isTop(mod: Mod | null): boolean {
  if (!mod?.unique) return mod?.tiers.length === 1 && mod.tiers[0] === 1
  const rolled = partsOf(mod).filter((m) => m.range)
  return rolled.length > 0 && rolled.every((m) => Math.abs(m.rolls[0]) === Math.max(...m.range!.map(Math.abs)))
}

export function renderSouls(choices: Choice[], mods: (Mod | null)[], o: SoulsView): string {
  const { height, width, measure } = o
  const size = Math.max(11, Math.round(height * 0.0135))
  const small = Math.round(size * 0.8)
  const pad = Math.round(size * 0.7)
  const gap = Math.round(size * 0.7)

  const rows = choices.map((choice, i) => {
    const mod = mods[i]
    return {
      y: choice.y,
      tier: tierLabel(mod),
      // So that a digit that was misread is seen before the choice is made.
      roll: mod && !mod.unique ? partsOf(mod).filter((m) => m.rolls.length).map((m) => m.rolls.join('–')).join(' · ') : '',
      ranges: rangeLabels(mod),
      color: isTop(mod) ? COLOR.rich : mod ? COLOR.text : COLOR.dim,
    }
  })
  const most = (of: (r: (typeof rows)[number]) => number) => Math.ceil(Math.max(0, ...rows.map(of)))
  const tierW = most((r) => measure(r.tier, size, true))
  const rollW = most((r) => measure(r.roll, small, false))
  const inner = tierW + (rollW ? gap + rollW : 0)
  const dots = Math.round(size * 1.5)
  // The ranges go below the rest, a tier on each line as far as there is room
  // before the next choice. Too many are no help.
  const single = Math.round(size * 1.9)
  const line = Math.round(small * 1.4)
  const apart = Math.min(choices[1].y - choices[0].y, choices[2].y - choices[1].y)
  const room = Math.max(1, Math.floor((apart * 0.94 - single) / line))
  const below = rows.map(({ ranges }) => {
    if (ranges.length > MOST_RANGES) return []
    const each = Math.ceil(ranges.length / room)
    return Array.from({ length: Math.ceil(ranges.length / each) || 0 }, (_, i) => ranges.slice(i * each, (i + 1) * each).join('  /  '))
  })
  const rangeW = Math.ceil(Math.max(0, ...below.flat().map((t) => measure(t, small, false))))
  const heights = below.map((lines) => single + (lines.length ? lines.length * line + Math.round(size * 0.1) : 0))
  const lines = [
    { text: o.kind, color: COLOR.text },
    { text: o.caption, color: COLOR.dim },
  ].flatMap(({ text, color }) => (text ? [{ text, color }] : []))
  const w = Math.ceil(Math.max(inner, rangeW, measure(o.title, size, true) + (o.affix ? gap + measure(o.affix, size, true) : 0) + dots, ...lines.map((l) => measure(l.text, small, false))) + 2 * pad)
  const head = Math.round(size * 1.35 + small * 0.15 + pad * 0.6 + small * 1.35 * lines.length)

  const first = Math.round(rows[0].y - heights[0] / 2)
  const level = first - head - Math.round(size * 0.5)
  const h = Math.round(rows[2].y + heights[2] / 2) - level

  // On the right of the Well, each label beside its choice; on its left when
  // there is no room. They are dragged as one.
  const pitch = (choices[2].y - choices[0].y) / 2
  const reach = Math.max(PANEL * pitch, ...choices.flatMap((c) => c.lines.map((l) => (l.x1 - l.x0) / 2 + size)))
  const after: Home = { edge: 'after', x: Math.round(choices[1].x + reach), side: 'left', y: level }
  const before: Home = { edge: 'before', x: Math.round(choices[1].x - reach), side: 'right', y: level }
  const homes = [after, before, inventoryEdge(o), ...windowEdges(o)]
  const at = placeAt(o.spot, homes, o, () => {
    const right = mount(after, w, Math.max(0, level), o, () => 0)
    return right.on ? right : mount(before, w, Math.max(0, level), o, () => Math.max(0, width - w))
  })(w, h)
  const x = Math.round(at.x)
  const top = Math.round(at.y)
  const down = top - level

  const text = (at: number, base: number, s: number, color: string, t: string, bold = false) =>
    `<text x="${at.toFixed(1)}" y="${base.toFixed(1)}" font-family="${FONT}" font-size="${s}" font-weight="${bold ? 700 : 400}" fill="${color}">${esc(t)}</text>`
  const radius = Math.round(size * 0.35)
  const panel = (y: number, high: number, edge: string) =>
    `<path ${shaped((mounted) => outline(x, y, w, high, radius, mounted), at.on?.side)} fill="${COLOR.panel}" stroke="${edge}" stroke-width="1"/>`

  const out = [
    `<rect ${HOVER.box}="1" x="${x}" y="${top}" width="${w}" height="${h}" rx="${radius}" fill="none"/>`,
    panel(top, head, COLOR.border),
    text(x + pad, top + pad * 0.4 + size, size, COLOR.accent, o.title, true),
    ...(o.affix ? [text(x + pad + measure(o.title, size, true) + gap, top + pad * 0.4 + size, size, COLOR.text, o.affix, true)] : []),
    ...lines.map((l, n) => text(x + pad, top + pad * 0.4 + size * 1.25 + small * (1 + 1.35 * n), small, l.color, l.text)),
    grip(x + w - pad - size * 0.4, top + pad * 0.4 + size * 0.65, size),
    handle({ x, y: top, w, h: head }),
  ]
  for (const [i, r] of rows.entries()) {
    const y = Math.round(r.y - heights[i] / 2) + down
    const base = y + single / 2 + size * 0.36
    out.push(panel(y, heights[i], COLOR.border))
    out.push(text(x + pad, base, size, r.color, r.tier, true))
    if (r.roll) out.push(text(x + pad + tierW + gap, base, small, COLOR.dim, r.roll))
    below[i].forEach((t, n) => out.push(text(x + pad, y + single + n * line + small * 0.75, small, COLOR.dim, t)))
  }
  return svg(width, height, [movable(out, homes)])
}
