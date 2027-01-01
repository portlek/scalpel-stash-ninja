/** Reads what the Well of Souls offers, and for which item. */

import type { Rgba } from '../core/image'
import type { Ocr } from '../core/ocr'
import { type Choice, lineImage } from './choices'
import type { Covered, Souls } from './find'
import { type Affix, type Item, matchChoices, matchMod, type Mod, possibleUnique, sameAffix } from './mods'
import { locateTooltip, nearOf, readTooltip, type Tooltip } from './tooltip'

export interface Reading {
  /** What each choice says, for the log. */
  lines: string[]
  /** Null where no modifier says that. */
  mods: (Mod | null)[]
  /** Whether they are prefixes or suffixes; null where that is not known. */
  affix: Affix | null
  /** Null without its tooltip, or when that was not read. */
  item: Item | null
  /** The one unique that can have all three: without a tooltip that is likely, not sure. */
  possible: string | null
  tooltip: Tooltip | null
  /** What its title says, for the log. */
  title: string
}

/** Whether the cursor (px of the frame) is on the item, above the choices. Only
 *  then the tooltip on screen is that item's, and not one's in the inventory. */
export function onItem(cursor: { x: number; y: number }, choices: Choice[]): boolean {
  const pitch = (choices[2].y - choices[0].y) / 2
  const up = choices[0].y - cursor.y
  return Math.abs(cursor.x - choices[0].x) < pitch * 1.25 && up > pitch * 0.55 && up < pitch * 4
}

/** Whether the game shows the item as pointed at: what is behind it turns from
 *  navy to green, (4, 28, 3). The place of the cursor as Scalpel has it can be
 *  an old one on Linux; with a controller there is only that. */
export function isLit(img: Rgba, choices: Choice[]): boolean {
  const pitch = (choices[2].y - choices[0].y) / 2
  const [x0, x1] = [choices[0].x - pitch * 0.6, choices[0].x + pitch * 0.6].map(Math.round)
  const [y0, y1] = [choices[0].y - pitch * 3.2, choices[0].y - pitch * 0.85].map(Math.round)
  let green = 0
  let navy = 0
  for (let y = Math.max(0, y0); y < y1; y++) {
    for (let x = Math.max(0, x0); x < Math.min(img.width, x1); x++) {
      const o = (y * img.width + x) * 4
      const [r, g, b] = [img.data[o], img.data[o + 1], img.data[o + 2]]
      if (g >= 16 && g < 64 && r < g * 0.5 && b < g * 0.5) green++
      else if (b >= 16 && b < 64 && r < b * 0.5 && g < b * 0.5) navy++
    }
  }
  return green > navy * 2 && green > (x1 - x0) * (y1 - y0) * 0.05
}

/** As `onItem`, where a tooltip covers a part of the choices. */
export function onCoveredItem(cursor: { x: number; y: number }, { left, pitch }: Covered): boolean {
  return left.some((c) => {
    const { x0, x1 } = c.lines[0]
    const up = c.y - cursor.y
    return cursor.x > x0 - pitch * 2 && cursor.x < x1 + pitch * 3 && up > pitch * 0.5 && up < pitch * 6
  })
}

/** The choices for an item that was read before; null when it cannot have them,
 *  for then it is another one that lies in the Well. */
export function forKnown(lines: string[], item: Item): Pick<Reading, 'mods' | 'affix'> | null {
  const mods = lines.map((line) => matchMod(line, item))
  const any = matchChoices(lines)
  return mods.some(Boolean) && mods.every((mod, i) => mod || !any[i]) ? sameAffix(mods) : null
}

/** `frame`: the picture as it was captured. With another shift than a gain, the
 *  tooltip's colours can be closer to the game's there. */
export async function readSouls({ img, choices }: Souls, frame: Rgba, hovered: boolean, ocr: Ocr): Promise<Reading> {
  const pictures = hovered ? (img === frame ? [img] : [img, frame]) : []
  let tooltip: Tooltip | null = null
  let read: Awaited<ReturnType<typeof readTooltip>> | null = null
  const readItem = async () => {
    for (const picture of pictures) {
      const at = locateTooltip(picture, nearOf(choices))
      if (!at) continue
      tooltip = at
      read = await readTooltip(picture, at, ocr)
      if (read.item) return
    }
  }
  const [lines] = await Promise.all([
    Promise.all(
      choices.map(async (c) => {
        const parts = await Promise.all(c.lines.map((line) => ocr(lineImage(img, line))))
        return parts.map((s) => s.trim()).join(' ')
      }),
    ),
    readItem(),
  ])
  return { lines, tooltip, ...result(lines, read, !!tooltip) }
}

function result(lines: string[], read: Awaited<ReturnType<typeof readTooltip>> | null, seen: boolean): Omit<Reading, 'lines' | 'tooltip'> {
  const item = read?.item ?? null
  const guess = seen ? null : possibleUnique(lines)
  const mods = guess?.mods ?? (item ? lines.map((line) => matchMod(line, item)) : matchChoices(lines))
  return { item, title: read?.title ?? '', possible: guess?.name ?? null, ...sameAffix(mods) }
}
