/** Shows the tiers of the Well of Souls' choices. */

import type { Frame } from '../core/capture'
import { canvasMeasure } from '../core/draw'
import { wireHover } from '../core/hover'
import type { Box } from '../core/image'
import { lineOcr as ocr, LOADING_OCR } from '../core/ocr'
import type { Spot } from '../core/spot'
import { ms, type Report, type Session } from '../session'
import { moveBox } from '../settings'
import type { Band } from './choices'
import { type Covered, findSouls, type Souls } from './find'
import { Memory } from './memory'
import { type Item, kindOf, likelyKind, partsOf, tierLabel } from './mods'
import { forKnown, isLit, onCoveredItem, onItem, readSouls } from './read'
import { renderSouls } from './render'
import { locateTooltip, nearOf, readTooltip, type Tooltip } from './tooltip'

const memory = new Memory()

const AFFIX = { p: 'Prefix', s: 'Suffix' } as const

const nameOf = (item: Item) => item.name ?? item.baseType

const box = (bands: Band[], by: number): Box => {
  const x = Math.max(0, Math.min(...bands.map((b) => b.x0)) - by)
  const y = Math.max(0, Math.min(...bands.map((b) => b.y0)) - by)
  return { x, y, w: Math.max(...bands.map((b) => b.x1)) + by - x, h: Math.max(...bands.map((b) => b.y1)) + by - y }
}

const tooltipBox = (t: Tooltip, by: number) => box([t.base, ...(t.name ? [t.name] : []), ...t.rows], by)

/** The cursor in px of the frame, when it is in the game. */
async function cursorIn(s: Session, { scale }: Frame): Promise<{ x: number; y: number } | null> {
  const at = await s.ctx.getCursorPosition().catch(() => null)
  return at && { x: at.x * scale, y: at.y * scale }
}

const WAIT_MS = 90_000
const LOOK_MS = 200
/** Looks after each move of the cursor, as the tooltip takes a moment to go, and
 *  in all before it is said that the choices are not found. */
const LOOKS = 4
const MOST_LOOKS = 60
/** A look even when the cursor does not seem to have moved. */
const ANYWAY_MS = 1000

/** Waits for the cursor to leave the item, whose tooltip covers the choices, and
 *  goes on with what is seen then. Looks only when the cursor has moved. */
async function onceUncovered(s: Session, item: Item, first: Frame, areas: Box[]): Promise<Report | null> {
  s.clear()
  void s.busy(`${nameOf(item)} read. Move the cursor off it to see all choices.`)
  const until = performance.now() + WAIT_MS
  let last = await cursorIn(s, first)
  let missed = 0
  let left = 0
  let looks = 0
  let looked = performance.now()
  while (performance.now() < until && missed < 3 && looks < MOST_LOOKS) {
    await new Promise((r) => setTimeout(r, LOOK_MS))
    if (!s.current()) return null
    const at = await cursorIn(s, first)
    if (at && (!last || Math.hypot(at.x - last.x, at.y - last.y) > first.img.height * 0.015)) {
      last = at
      left = LOOKS
    }
    if (!left && performance.now() - looked < ANYWAY_MS) continue
    looked = performance.now()
    left = Math.max(0, left - 1)
    looks++
    const frame = await s.capture.fresh()
    s.capture.close()
    if (!s.current()) return null
    // Without a stream of the game there is no further picture of it.
    if (!frame) missed++
    const souls = frame && findSouls(frame.img)
    if (!souls || isLit(souls.img, souls.choices)) continue
    // The place of the cursor can be an old one: the tooltip is gone or it is not.
    if (!(at && onItem(at, souls.choices)) || !locateTooltip(souls.img, nearOf(souls.choices))) return priceSouls(s, frame, souls)
  }
  s.warn(`Stash Ninja: ${nameOf(item)} was read, but not the choices. Press the hotkey again with the cursor off the item.`)
  return { log: [`item: ${nameOf(item)}; its tooltip covered the choices`], frame: first, areas }
}

/** The choices are covered in part: reads the item, and waits for them. Null
 *  when it is no item in the Well. */
export async function priceCovered(s: Session, frame: Frame, covered: Covered): Promise<Report | null> {
  const cursor = await cursorIn(s, frame)
  if (cursor && !onCoveredItem(cursor, covered)) return null
  s.capture.close()
  await s.busy(ocr.ready ? 'Reading the item…' : LOADING_OCR)
  const { item } = await readTooltip(covered.img, covered.tooltip, await ocr.get())
  if (!item || !s.current()) return null
  memory.set(item)
  return onceUncovered(s, item, frame, [tooltipBox(covered.tooltip, Math.round(covered.pitch / 2))])
}

export async function priceSouls(s: Session, frame: Frame, souls: Souls): Promise<Report | null> {
  const start = performance.now()
  const { choices, gain } = souls
  s.capture.close()
  const cursor = await cursorIn(s, frame)
  const hovered = isLit(souls.img, choices) || (!!cursor && onItem(cursor, choices))
  await s.busy(ocr.ready ? 'Reading the choices…' : LOADING_OCR)
  const reader = await ocr.get()
  if (!s.current()) return null
  const reading = await readSouls(souls, frame.img, hovered, reader)
  if (!s.current()) return null
  const { lines, tooltip, title } = reading
  let { mods, affix, item, possible } = reading
  const pitch = (choices[2].y - choices[0].y) / 2
  let saved = false
  const areas = [box(choices.flatMap((c) => c.lines), Math.round(pitch))]
  if (tooltip) areas.push(tooltipBox(tooltip, Math.round(pitch / 2)))
  // For a bug report: what should have been the tooltip.
  if (hovered && !item) areas.push({ x: 0, y: 0, w: frame.img.width, h: Math.round(choices[0].y - pitch) })
  if (item) {
    memory.set(item)
    // A line the tooltip reaches over is cut short. Below its last row are the
    // hidden modifier and a hint.
    const bottom = (tooltip?.rows.at(-1)?.y1 ?? 0) + pitch
    if (mods.some((mod, i) => !mod && choices[i].lines[0].y0 < bottom)) return onceUncovered(s, item, frame, areas)
  } else if (!tooltip) {
    const known = memory.get()
    const fitting = known && forKnown(lines, known)
    if (fitting) {
      ;({ mods, affix } = fitting)
      item = known
      possible = null
      saved = true
    }
  }

  const log = [
    `choices: ${affix ? AFFIX[affix] : 'prefix or suffix not known'}`,
    `item: ${item ? `${item.name ?? item.rarity} (${item.baseType})${saved ? ', read before' : ''}` : possible ? `possibly ${possible}` : tooltip ? `tooltip not read: ${JSON.stringify(title)}` : hovered ? 'no tooltip found' : `not pointed at, cursor ${cursor ? `${Math.round(cursor.x)},${Math.round(cursor.y)}` : 'unknown'}`}`,
    ...lines.map((line, i) => `${JSON.stringify(line)} -> ${mods[i] ? `${partsOf(mods[i]).map((m) => m.text).join(' + ')} ${tierLabel(mods[i])}` : 'no match'}`),
    ...(gain === 1 ? [] : [`HDR: colours read as ${gain}x brighter than the game drew them`]),
  ]
  const report = (): Report => ({ log: [...log, `read after ${ms(read)}`], frame, areas })
  const read = performance.now() - start
  if (!mods.some(Boolean)) {
    s.warn('Stash Ninja: the choices of the Well of Souls could not be read. The game has to be in English.')
    return report()
  }

  const draw = () => {
    const svg = s.showSvg(
      renderSouls(choices, mods, {
        width: frame.img.width,
        height: frame.img.height,
        title: item ? (saved ? 'Saved · ' : '') + nameOf(item) : possible ? `Possibly ${possible}` : 'Possible tiers',
        affix: affix && AFFIX[affix],
        kind: item ? kindOf(item.baseType) : possible ? null : likelyKind(lines),
        caption: item ? null : 'Point at the item, then press the hotkey twice',
        spot: s.cfg.boxSpots.souls,
        measure: canvasMeasure(),
      }),
      frame.scale,
    )
    const onMove = (to: Spot) => {
      moveBox(s.ctx, s.cfg, 'souls', to)
      if (s.current()) draw()
    }
    wireHover(s.ctx, svg, frame.scale, { onMove })
  }
  draw()
  return report()
}
