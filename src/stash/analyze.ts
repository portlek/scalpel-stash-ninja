/** From a game frame to priced stash items. */

import { readCount, readCountByTemplates } from '../core/count'
import type { TemplateReader } from '../core/digits'
import type { Box, Rgba } from '../core/image'
import type { Ocr } from '../core/ocr'
import type { PriceBook } from '../core/prices'
import { findItems, panelRect } from './detect'
import { type IconGroup, identify } from './identify'
import { byTier, tierMarks } from './tier'

export type Status =
  /** One known item with a price. */
  | 'priced'
  /** Its icon is shared by several items (Greater and Perfect orbs, uncut
   *  gems of every level): valued at the cheapest of them. */
  | 'ambiguous'
  /** Recognised, but the snapshot has no price for it. */
  | 'unpriced'
  /** Not an exchange item, or not recognised with confidence. */
  | 'unknown'

export interface StashItem {
  box: Box
  status: Status
  /** The item, or for 'ambiguous' every item the icon can be. */
  names: string[]
  count: number
  /** How the stack size was read: by the digit templates, or by OCR where
   *  they were unsure (or not given). */
  countBy: 'templates' | 'ocr'
  /** Value of one item in the book's base currency (the lowest candidate's
   *  for 'ambiguous'), when priced. */
  each: number | null
  total: number | null
  /** Match details, for the debug log. */
  best: number
  second: number
  /** Distance ratio to the nearest lookalike, on the pixels they differ in. */
  apart: number
  nearest: string
}

export interface Analysis {
  items: StashItem[]
  /** Side of one stash cell in frame px. */
  cell: number
  log: string[]
}

/** Items in the stash panel of a full game frame, or in `area` when given. */
export function locate(img: Rgba, area?: Box): { boxes: Box[]; cell: number } {
  const { items, cell } = findItems(img, area ?? panelRect(img.width, img.height))
  return { boxes: items, cell }
}

export async function analyze(
  img: Rgba,
  located: { boxes: Box[]; cell: number },
  icons: IconGroup[],
  book: PriceBook,
  read: Ocr,
  /** The brightest value `img` holds (Calibration.white). */
  white = 255,
  /** Digit templates for `img`'s height: stack sizes are read with them,
   *  and with `read` only where they are unsure. Without them, with `read`. */
  templates?: TemplateReader,
  /** The frame to compare with `icons` (Calibration.picture). */
  picture: Rgba = img,
  /** Told of each item as soon as it is read, and asked for a break after each. */
  progress?: { got(item: StashItem): void; breathe(): Promise<void> },
): Promise<Analysis> {
  const { boxes, cell } = located
  const log: string[] = [`${boxes.length} items, cell ${cell} px`]
  const readItem = async (box: Box): Promise<StashItem> => {
    const id = identify(picture, box, cell, icons)
    const base = { box, best: id.best, second: id.second, apart: id.apart, nearest: id.nearest.names.join(' / ') }
    if (!id.group) return { ...base, status: 'unknown', names: [], count: 1, countBy: 'templates', each: null, total: null }
    const byTemplates = templates && readCountByTemplates(img, box, templates, white)
    const countBy = byTemplates?.sure ? 'templates' : 'ocr'
    const count = byTemplates?.sure ? byTemplates.count : await readCount(img, box, read, white, byTemplates?.found)
    // Greater and Perfect currency share the base icon: the tier mark tells them apart.
    const names = byTier(id.group.names, id.group.names.length > 1 ? tierMarks(img, id.at, white) : 0)
    const values = names.map((n) => book.value(n)).filter((v): v is number => v !== null)
    if (!values.length) return { ...base, status: 'unpriced', names, count, countBy, each: null, total: null }
    const each = Math.min(...values)
    return { ...base, status: names.length > 1 ? 'ambiguous' : 'priced', names, count, countBy, each, total: each * count }
  }
  const work: Promise<StashItem>[] = []
  for (const box of boxes) {
    const item = readItem(box)
    work.push(item)
    if (!progress) continue
    // Not waited for: one that needs OCR would hold up the others.
    item.then(progress.got).catch(() => undefined)
    await progress.breathe()
  }
  const items = await Promise.all(work)
  for (const it of items) {
    const at = `${it.box.x},${it.box.y}`
    const score = `d ${it.best.toFixed(1)}/${it.second.toFixed(1)} apart ${it.apart.toFixed(2)}`
    if (it.status === 'unknown') log.push(`${at} unknown (${score}, nearest ${it.nearest})`)
    else log.push(`${at} ${it.count}x${it.countBy === 'ocr' && templates ? ' (OCR)' : ''} ${it.names.join(' / ')} ${it.status} ${it.each?.toFixed(3) ?? '-'} ${book.base} (${score})`)
  }
  return { items, cell, log }
}

export interface Summary {
  total: number
  /** Part of `total` from ambiguous items (a lower bound for them). */
  ambiguous: number
  priced: number
  /** Recognised, but poe.ninja has no price for them. */
  unpriced: number
  /** Not recognised (not an exchange item, or no confident match). */
  unknown: number
  /** Priced items, one entry per item (its stacks added up), most valuable first. */
  top: ItemTotal[]
}

/** Every stack of one item (or of one shared icon) in the tab. */
export interface ItemTotal {
  names: string[]
  status: Status
  count: number
  total: number
  stacks: StashItem[]
}

export function summarize(items: StashItem[]): Summary {
  const valued = items.filter((i) => i.total !== null)
  const byItem = new Map<string, ItemTotal>()
  for (const it of valued) {
    const key = it.names.join('\n')
    const t = byItem.get(key) ?? { names: it.names, status: it.status, count: 0, total: 0, stacks: [] }
    t.count += it.count
    t.total += it.total ?? 0
    t.stacks.push(it)
    byItem.set(key, t)
  }
  return {
    total: valued.reduce((s, i) => s + (i.total ?? 0), 0),
    ambiguous: valued.filter((i) => i.status === 'ambiguous').reduce((s, i) => s + (i.total ?? 0), 0),
    priced: valued.length,
    unpriced: items.filter((i) => i.status === 'unpriced').length,
    unknown: items.filter((i) => i.status === 'unknown').length,
    top: [...byItem.values()].sort((a, b) => b.total - a.total),
  }
}
