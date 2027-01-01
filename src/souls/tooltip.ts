/**
 * Reads the item in the Well of Souls off its tooltip, which the game shows
 * while the cursor is on the item: its base decides which tiers there are.
 *
 * From Well of Souls for Scalpel by sengokudaikon (MIT, see LICENSE here).
 */

import type { Rgba } from '../core/image'
import type { Ocr } from '../core/ocr'
import { levenshtein, normName } from '../core/prices'
import wellMods from '../data/well-mods.json'
import { bands, type Choice, type Line, lineImage } from './choices'
import { type Item, uniqueName, uniquesOn } from './mods'

export interface Tooltip {
  name?: Line
  base: Line
  /** What is below the title: by these it is known for a tooltip. */
  rows: Line[]
}

/** Where the Well is: the middle of its choices, the distance between them, and
 *  how far down a title can be. */
export interface Near {
  x: number
  pitch: number
  bottom: number
}

export function nearOf(choices: Choice[]): Near {
  const pitch = (choices[2].y - choices[0].y) / 2
  return { x: choices[0].x, pitch, bottom: Math.floor(choices[0].y - pitch * 0.45) }
}

// A rare's second gold line is centred over the class and stats. Its first
// line (the random name) can be obscured. Don't OCR the inventory or chat.
export function locateTooltip(img: Rgba, { x, pitch, bottom }: Near): Tooltip | null {
  const { width, height } = img
  const area = { x0: 0, x1: width - 1, y0: 0, y1: bottom }
  const candidates: { base: Line; name?: Line }[] = []
  for (const kind of ['rare', 'unique'] as const) {
    const headers = bands(img, area, kind, pitch).filter(
      (l) => l.h >= pitch * 0.1 && l.x1 - l.x0 > pitch * 0.55 && Math.abs(l.x - x) > pitch * 1.45,
    )
    // Orange flavour text can also form centred pairs. Require a title, base
    // and class together, then verify the exact name/base pair after OCR.
    for (const base of headers) {
      if (kind === 'rare') candidates.push({ base })
      else {
        const name = headers.find(
          (l) => Math.abs(l.x - base.x) < pitch * 0.1 && base.y - l.y > pitch * 0.16 && base.y - l.y < pitch * 0.34,
        )
        if (name) candidates.push({ base, name })
      }
    }
  }
  if (candidates.length > 18) return null
  let found: Tooltip | null = null
  for (const { base, name } of candidates) {
    const box = {
      x0: Math.max(0, Math.floor(base.x - pitch * 4)),
      x1: Math.min(width - 1, Math.ceil(base.x + pitch * 4)),
      y0: base.y1 + 1,
      y1: Math.min(height - 1, Math.ceil(base.y + pitch * 5)),
    }
    const rows: Line[] = []
    for (const line of bands(img, box, 'stat', pitch)) {
      if (
        Math.abs(line.x - base.x) > pitch * 0.09 ||
        line.x1 - line.x0 < pitch * (name ? 0.25 : 0.4) ||
        line.h < pitch * 0.095
      )
        continue
      const gap = (line.y - (rows.at(-1)?.y ?? base.y)) / pitch
      if (gap > (rows.length ? 0.56 : 0.62)) break
      if (gap < (rows.length ? 0.19 : 0.3)) continue
      rows.push(line)
      if (rows.length === 14) break
    }
    if (!rows.length || (!name && rows.length < 2)) continue
    if (name && (rows[0].y - base.y > pitch * 0.52 || rows[0].x1 - rows[0].x0 > pitch * 2.3)) continue
    if (found) return null
    found = { base, rows, name }
  }
  return found
}

const names = new Map(Object.keys(wellMods.bases).map((name) => [normName(name), name]))

/** The base of that name. One letter may be misread, as long as that leaves one base. */
function findBase(title: string): string | undefined {
  const read = normName(title)
  const near = names.has(read) ? [read] : [...names.keys()].filter((n) => Math.abs(n.length - read.length) < 2 && levenshtein(n, read) < 2)
  return near.length === 1 ? names.get(near[0]) : undefined
}

/** The item of that title: a unique's has its name too. */
export function tooltipItem(title: string, name?: string): Item | null {
  const baseType = findBase(title)
  if (!baseType) return null
  if (name === undefined) return { baseType, rarity: 'Rare' }
  const unique = uniqueName(name, baseType)
  return unique ? { name: unique, baseType, rarity: 'Unique' } : null
}

const isUniqueBase = (title: string) => uniquesOn(findBase(title) ?? '').length > 0

/** The item the tooltip is of, or null when its name or base was not read; and
 *  the text of its title, for the log. */
export async function readTooltip(img: Rgba, box: Tooltip, ocr: Ocr): Promise<{ item: Item | null; title: string }> {
  const [name, base] = await Promise.all([
    box.name ? ocr(lineImage(img, box.name, 'unique')) : undefined,
    ocr(lineImage(img, box.base, box.name ? 'unique' : 'rare')),
  ])
  // With some display settings a rare's gold passes for a unique's orange. The
  // Well takes a few uniques only, so on another's base it is a rare.
  const item = tooltipItem(base, name) ?? (isUniqueBase(base) ? null : tooltipItem(base))
  return { item, title: [name, base].filter(Boolean).map((s) => s!.trim()).join(', ') }
}
