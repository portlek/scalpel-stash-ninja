/**
 * The box beside a game window: a panel that looks like Scalpel's own, with
 * sections of rows. Every window's list is drawn by this one, as SVG in
 * frame px. What a row stands for is outlined while it is hovered (hover.ts).
 */

import { COLOR, esc, FONT, type Measure, outline, turning } from './draw'
import { HOVER } from './hover'
import type { Box } from './image'
import type { Home, Place } from './spot'
import { convert, type Currency, formatAmount, type PriceBook, type Unit, UNIT_SHORT } from './prices'

/** A piece of a cell: text, or a currency: its picture and its short name, for
 *  at this size the orbs look much alike. */
export type Run = string | { unit: Unit } | { dim: string }

export interface Cell {
  runs: Run[]
  color?: string
  bold?: boolean
  right?: boolean
  /** The cell that is cut short when the box would get too wide: a name. */
  flex?: boolean
}

export interface BoxRow {
  cells: Cell[]
  /** What is outlined on screen while the row is hovered. */
  marks: Box[]
  /** Its part of the largest value listed: a bar behind the row, 0 to 1. */
  share?: number
  faded?: boolean
}

/** The name of a column. With `sort`, a click on it asks for that order. */
export type Column = string | { name: string; sort: string; active: boolean }

export interface BoxSection {
  title: string
  /** At the right of the title. */
  total?: Run[]
  note?: string | string[]
  /** What each column is, in small print above the rows. */
  columns?: Column[]
  rows: BoxRow[]
  /** Small print below the rows. */
  foot?: string[]
}

export interface BoxSpec {
  /** Under the plugin's name: the league. */
  caption: string
  /** More is still to come: said in place of the caption, with a turning arrow. */
  busy?: string
  sections: BoxSection[]
}

/** Pictures of the currencies; without one there is just the short name. */
export type Icons = Partial<Record<Unit, string>>

/** A value in the currency to show it in, as a cell's runs. */
export function money(book: PriceBook, value: number, currency: Currency, before = ''): Run[] {
  const { amount, unit } = convert(book, value, currency)
  return [before + formatAmount(amount), { unit }]
}

/** "1 div = 353 ex", for the caption. */
export function captionOf(league: string, book: PriceBook): string {
  const { divine, exalted } = book.rates
  return divine && exalted ? `${league} · 1 div = ${formatAmount(divine / exalted)} ex` : league
}

const NAME = 'Stash Ninja'

/** Dots that say the box can be dragged, around (`x`, `y`). */
export function grip(x: number, y: number, size: number): string {
  const step = size * 0.36
  const dots = [-1, 0, 1].flatMap((c) => [-0.5, 0.5].map((r) => `<circle cx="${(x + c * step).toFixed(1)}" cy="${(y + r * step).toFixed(1)}" r="${(size * 0.09).toFixed(1)}"/>`))
  return `<g fill="${COLOR.dim}">${dots.join('')}</g>`
}

/** The shape of a part of a box, and the one it has once it is dragged off its edge (hover.ts). */
export const shaped = (draw: (side?: Home['side']) => string, mounted?: Home['side']) => `d="${draw(mounted)}" ${HOVER.loose}="${draw()}"`

/** The parts of a box, to be dragged as one and mounted on `homes`. */
export const movable = (parts: string[], homes: readonly Home[]) =>
  `<g ${HOVER.panel}="${esc(JSON.stringify(homes)).replace(/"/g, '&quot;')}" style="user-select:none">${parts.join('')}</g>`

/** What a box is dragged by. */
export const handle = ({ x, y, w, h }: Box) =>
  `<rect ${HOVER.grip}="1" x="${x}" y="${y}" width="${w}" height="${h}" fill="transparent" pointer-events="all" style="cursor:move;touch-action:none"/>`

/** The panel itself, with a band of `head` px at its top for the names. */
function frame({ x, y, w, h }: Box, head: number, r: number, mounted?: Home['side']): string {
  const shape = (draw: (side?: Home['side']) => string) => shaped(draw, mounted)
  const band = (side?: Home['side']) => {
    const left = side === 'left' ? 0 : r
    const right = side === 'right' ? 0 : r
    return `M${x} ${y + head}V${y + left}a${left} ${left} 0 0 1 ${left} ${-left}H${x + w - right}a${right} ${right} 0 0 1 ${right} ${right}V${y + head}Z`
  }
  return (
    `<rect ${HOVER.box}="1" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="none"/>` +
    `<path ${shape((side) => outline(x, y, w, h, r, side))} fill="${COLOR.panel}"/>` +
    `<path ${shape(band)} fill="${COLOR.card}"/>` +
    rule(x, y + head, w) +
    `<path ${shape((side) => outline(x + 0.5, y + 0.5, w - 1, h - 1, r, side))} fill="none" stroke="${COLOR.border}"/>`
  )
}

const rule = (x: number, y: number, w: number) => `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${COLOR.border}"/>`

/** Text cut to `room` px, with an ellipsis. */
function cut(text: string, room: number, width: (s: string) => number): string {
  if (width(text) <= room) return text
  let n = text.length
  while (n > 1 && width(`${text.slice(0, n).trimEnd()}…`) > room) n--
  return `${text.slice(0, n).trimEnd()}…`
}

export interface BoxOptions {
  /** Font size of the rows, in frame px. */
  size: number
  measure: Measure
  icons: Icons
  /** Px the box may be wide at most: for that the letters shrink, down to
   *  `minSize`, and then names are cut. */
  maxWidth?: number
  minSize?: number
  minWidth?: number
  /** The edges it can be mounted on when it is dragged. */
  homes?: readonly Home[]
}

/** Draws the box where `place` puts one of its size. Once nothing more is to
 *  come, it can be dragged by its band: until then it is drawn again and again. */
export function drawBox(spec: BoxSpec, place: Place, o: BoxOptions): string {
  const { size, measure, icons } = o
  const line = Math.round(size * 1.7)
  const pad = Math.round(size * 1.15)
  const gap = Math.round(size * 0.8)
  const small = Math.round(size * 0.85)
  const large = Math.round(size * 1.25)
  const runWidth = (r: Run, s: number, bold: boolean) =>
    typeof r === 'string' ? measure(r, s, bold) : 'dim' in r ? measure(r.dim, s, false) : (icons[r.unit] ? s * 1.6 : s * 0.25) + unitWidth(s)
  // All units are as wide as the widest, so the numbers before them line up.
  const unitWidth = (s: number) => measure('div', s * 0.85, false)
  const width = (runs: Run[], s: number, bold = false) => runs.reduce((sum, r) => sum + runWidth(r, s, bold), 0)

  const draw = (runs: Run[], x: number, base: number, s: number, color: string, bold = false): string => {
    let at = x
    const out: string[] = []
    for (const r of runs) {
      const w = runWidth(r, s, bold)
      if (typeof r !== 'string' && 'unit' in r) {
        const icon = icons[r.unit]
        const side = Math.round(s * 1.35)
        if (icon) out.push(`<image href="${esc(icon)}" x="${(at + s * 0.12).toFixed(1)}" y="${(base - s * 0.36 - side / 2).toFixed(1)}" width="${side}" height="${side}"/>`)
        out.push(
          `<text x="${(at + w - unitWidth(s)).toFixed(1)}" y="${base}" font-family="${FONT}" font-size="${(s * 0.85).toFixed(1)}" fill="${color}" fill-opacity="0.75">${UNIT_SHORT[r.unit]}</text>`,
        )
      } else {
        const dim = typeof r !== 'string'
        const text = dim ? r.dim : r
        out.push(
          `<text x="${at.toFixed(1)}" y="${base}" xml:space="preserve" font-family="${FONT}" font-size="${s}" font-weight="${bold && !dim ? 700 : 400}" fill="${dim ? COLOR.dim : color}">${esc(text)}</text>`,
        )
      }
      at += w
    }
    return out.join('')
  }

  // A sorting column has a triangle after its name.
  const columnWidth = (c: Column) => (typeof c === 'string' ? measure(c, small, false) : measure(c.name, small, true) + small)
  const notes = (s: BoxSection) => [s.note ?? []].flat()

  // The columns line up through all sections.
  const rows = spec.sections.flatMap((s) => s.rows)
  const columns = Math.max(0, ...rows.map((r) => r.cells.length))
  const cols = Array.from({ length: columns }, (_, c) => Math.ceil(Math.max(0, ...rows.map((r) => (r.cells[c] ? width(r.cells[c].runs, size, r.cells[c].bold) : 0)))))
  for (const s of spec.sections) if (s.rows.length) s.columns?.forEach((column, c) => (cols[c] = Math.max(cols[c], Math.ceil(columnWidth(column)))))
  const flex = Math.max(0, rows[0]?.cells.findIndex((c) => c.flex) ?? 0)
  const inner = () => cols.reduce((a, b) => a + b, 0) + Math.max(0, columns - 1) * gap
  const caption = spec.busy ?? spec.caption
  // Headings are small capitals set wide, as in Scalpel's settings; totals are on a pill.
  const heading = (t: string) => measure(t.toUpperCase(), small, true) + t.length * small * 0.12
  const edge = Math.round(size * 0.45)
  const pill = Math.round(size * 0.65)
  const others = Math.max(
    measure(NAME, large, true) + large * 2,
    measure(caption, small, false),
    ...spec.sections.flatMap((s) => [
      heading(s.title) + 2 * gap + width(s.total ?? [], large, true) + 2 * pill,
      ...notes(s).map((n) => measure(n, small, false)),
      ...(s.foot ?? []).map((f) => measure(f, small, false)),
    ]),
  )
  const wide = Math.max(inner(), others, (o.minWidth ?? 0) - 2 * pad)
  const most = Math.max(others, (o.maxWidth ?? Infinity) - 2 * pad)
  const w = Math.ceil(Math.min(wide, most))
  if (w < inner() && size > (o.minSize ?? size)) return drawBox(spec, place, { ...o, size: size - 1 })
  // Room to spare goes to the names, and what is missing is taken from them.
  if (columns) cols[flex] = Math.max(size * 3, cols[flex] + w - inner())

  const band = Math.round(pad * 1.2 + large * 1.1 + small * 1.1)
  const head = band + Math.round(size * 0.7)
  const titled = Math.round(large * 1.9)
  const headed = Math.round(small * 1.9)
  const sectionHeight = (s: BoxSection) =>
    titled + notes(s).length * Math.round(small * 1.6) + (s.columns && s.rows.length ? headed : 0) + s.rows.length * line + (s.foot ?? []).length * Math.round(small * 1.55) + (s.rows.length ? Math.round(size * 0.3) : 0)
  const between = Math.round(size * 1.1)
  const h = head + spec.sections.reduce((sum, s) => sum + sectionHeight(s), 0) + (spec.sections.length - 1) * between + Math.round(pad * 0.95)

  const total = { w: w + 2 * pad, h }
  const spot = place(total.w, total.h)
  const x = Math.round(spot.x)
  const y = Math.round(spot.y)
  const left = x + pad
  const out = [frame({ x, y, ...total }, band, Math.round(size * 0.6), spot.on?.side)]
  // Apart from the box: they stay where they are when it is dragged.
  const highlights: string[] = []

  let top = y + Math.round(pad * 0.6)
  out.push(
    `<text x="${left}" y="${top + Math.round(large * 0.85)}" font-family="${FONT}" font-size="${large}" font-weight="700" fill="${COLOR.accent}">${NAME}</text>`,
    `<text x="${left}" y="${top + Math.round(large * 1.1 + small)}" font-family="${FONT}" font-size="${small}" fill="${spec.busy ? COLOR.text : COLOR.dim}">${esc(cut(caption, w, (s) => measure(s, small, false)))}</text>`,
  )
  if (spec.busy) out.push(turning(left + w - large * 0.5, top + large * 0.52, large * 0.42))
  else {
    out.push(
      grip(left + w - large * 0.5, top + large * 0.52, large),
      handle({ x, y, w: total.w, h: band }),
    )
  }
  top = y + head
  let k = 0
  spec.sections.forEach((s, i) => {
    if (i) {
      out.push(rule(x, top + Math.round(between * 0.5), total.w))
      top += between
    }
    const middle = top + Math.round(titled * 0.45)
    out.push(
      `<text x="${left}" y="${middle + Math.round(small * 0.36)}" font-family="${FONT}" font-size="${small}" font-weight="700" letter-spacing="${(small * 0.12).toFixed(1)}" fill="${COLOR.accent}">${esc(s.title.toUpperCase())}</text>`,
    )
    if (s.total) {
      const wide = width(s.total, large, true)
      const end = left + w + edge
      const high = Math.round(large * 1.5)
      out.push(
        `<rect x="${(end - wide - 2 * pill).toFixed(1)}" y="${middle - Math.round(high / 2)}" width="${(wide + 2 * pill).toFixed(1)}" height="${high}" rx="${high / 2}" fill="rgba(0,0,0,0.3)"/>`,
        draw(s.total, end - pill - wide, middle + Math.round(large * 0.36), large, COLOR.rich, true),
      )
    }
    top += titled
    for (const note of notes(s)) {
      out.push(`<text x="${left}" y="${top + Math.round(small * 0.9)}" font-family="${FONT}" font-size="${small}" fill="${COLOR.dim}">${esc(note)}</text>`)
      top += Math.round(small * 1.6)
    }
    if (s.columns && s.rows.length) {
      let at = left
      const base = top + Math.round(small * 1.3)
      s.columns.forEach((column, c) => {
        const wide = columnWidth(column)
        const start = s.rows[0].cells[c]?.right ? at + cols[c] - wide : at
        const text = (name: string, color: string, weight: number) =>
          `<text x="${start.toFixed(1)}" y="${base}" font-family="${FONT}" font-size="${small}" font-weight="${weight}" fill="${color}">${esc(name)}</text>`
        if (typeof column === 'string') out.push(text(column, COLOR.dim, 400))
        else {
          const color = column.active ? COLOR.accent : COLOR.dim
          const tip = start + wide - small * 0.4
          const area = { x: Math.min(at, start) - gap / 2, w: Math.max(cols[c], wide) + gap }
          out.push(
            `<g ${HOVER.sort}="${column.sort}" style="cursor:pointer"><rect x="${area.x.toFixed(1)}" y="${top}" width="${area.w.toFixed(1)}" height="${headed}" rx="3" fill="transparent" pointer-events="all"/>` +
              `${text(column.name, color, 700)}<path d="M${(tip - small * 0.32).toFixed(1)} ${(base - small * 0.52).toFixed(1)}h${(small * 0.64).toFixed(1)}l${(-small * 0.32).toFixed(1)} ${(small * 0.46).toFixed(1)}Z" fill="${color}" fill-opacity="${column.active ? 1 : 0.45}"/></g>`,
          )
        }
        at += cols[c] + gap
      })
      top += headed
    }
    const round = Math.round(size * 0.25)
    s.rows.forEach((r, n) => {
      if (n % 2 === 0) out.push(`<rect x="${left - edge}" y="${top}" width="${w + 2 * edge}" height="${line}" rx="${round}" fill="rgba(0,0,0,0.2)"/>`)
      if (r.share) out.push(`<rect x="${left - edge}" y="${top}" width="${Math.max(2, Math.round((w + 2 * edge) * Math.min(1, r.share)))}" height="${line}" rx="${round}" fill="${COLOR.accent}" fill-opacity="0.14"/>`)
      let at = left
      const cells = r.cells.map((c, j) => {
        const runs = j === flex ? fitted(c.runs, cols[j]) : c.runs
        const start = c.right ? at + cols[j] - width(runs, size, c.bold) : at
        at += cols[j] + gap
        return draw(runs, start, top + Math.round(line / 2 + size * 0.36), size, c.color ?? COLOR.text, c.bold)
      })
      out.push(
        `<g ${HOVER.row}="${k}"${r.faded ? ' opacity="0.6"' : ''}><rect x="${left - edge}" y="${top}" width="${w + 2 * edge}" height="${line}" rx="${round}" fill="transparent" pointer-events="all"/>${cells.join('')}</g>`,
      )
      highlights.push(
        `<g ${HOVER.highlight}="${k}" style="display:none">${r.marks.map((b) => mark(b, size)).join('')}</g>`,
      )
      top += line
      k++
    })
    if (s.rows.length) top += Math.round(size * 0.3)
    for (const f of s.foot ?? []) {
      out.push(`<text x="${left}" y="${top + Math.round(small * 0.95)}" font-family="${FONT}" font-size="${small}" fill="${COLOR.dim}">${esc(f)}</text>`)
      top += Math.round(small * 1.55)
    }
  })
  return highlights.join('') + movable(out, o.homes ?? [])

  /** Runs of which the last text is cut to `room` px. */
  function fitted(runs: Run[], room: number): Run[] {
    const last = runs[runs.length - 1]
    if (typeof last !== 'string' || width(runs, size) <= room) return runs
    return [...runs.slice(0, -1), cut(last, room - width(runs.slice(0, -1), size), (s) => measure(s, size, false))]
  }
}

/** The outline around what a hovered row stands for. */
function mark(b: Box, size: number): string {
  const glow = Math.max(2, Math.round(size / 5))
  return (
    `<rect x="${b.x - glow}" y="${b.y - glow}" width="${b.w + 2 * glow}" height="${b.h + 2 * glow}" rx="${glow}" ` +
    `fill="${COLOR.accent}" fill-opacity="0.16" stroke="${COLOR.accent}" stroke-width="${glow}"/>`
  )
}
