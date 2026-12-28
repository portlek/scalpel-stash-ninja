/** What to draw next to each reward row, and drawing it as SVG. */

import { esc, FONT, type Measure, svg, turning } from '../core/draw'
import type { Pair } from '../core/pairs'
import { convert, formatAmount, type PriceBook, type Unit, UNIT_SHORT } from '../core/prices'
import type { Config } from '../settings'
import type { Reading } from './read'
import type { Row } from './rows'

export type Tone = 'best' | 'normal' | 'unknown' | 'pending'

export interface Label {
  row: Row
  /** "34.9 ex", or "???" when the reward is not priced. */
  text: string
  /** Formatted amount without unit suffix (used alongside currency icon). */
  amount?: string
  /** Currency unit for icon lookup. */
  unit?: Unit
  /** "5.8 ea" for stacks, when enabled. */
  sub?: string
  tone: Tone
}

export const TONE_COLOR: Record<Tone, string> = {
  best: '#55c45a',
  normal: '#e0d8cc',
  unknown: '#e67e22',
  pending: '#9e9480',
}

const TONE_BORDER: Record<Tone, string> = {
  best: '#4caf50',
  normal: 'rgba(200,169,110,0.45)',
  unknown: '#e67e22',
  pending: 'rgba(56,56,77,0.75)',
}

const TONE_FILL: Record<Tone, string> = {
  best: '#1a2b20',
  normal: 'rgba(23,24,33,0.94)',
  unknown: 'rgba(23,24,33,0.94)',
  pending: 'rgba(23,24,33,0.88)',
}

/** The poe.ninja names the readings match, to look up their trade volume. */
export function matchedNames(readings: Reading[], book: PriceBook): string[] {
  return readings.flatMap((r) => {
    const m = r.reward && book.find(r.reward.name)
    return m ? [m.name] : []
  })
}

/** One label per reading: the stack's total in the chosen currency. With
 *  'auto', an item whose busiest currency pair is known (`busiest`, by
 *  poe.ninja name) is shown in that pair's currency. */
export function priceLabels(
  readings: Reading[],
  book: PriceBook,
  cfg: Pick<Config, 'currency' | 'showUnit' | 'highlightBest'>,
  busiest: ReadonlyMap<string, (Pair & { currency: Unit }) | null> = new Map(),
): { labels: Label[]; log: string[] } {
  const log: string[] = []
  const totals = readings.map((r) => {
    const m = r.reward && book.find(r.reward.name)
    if (!r.reward || !m) {
      log.push(`${JSON.stringify(r.text)} -> no match`)
      return null
    }
    const pair = cfg.currency === 'auto' ? busiest.get(m.name) : null
    log.push(
      `${JSON.stringify(r.text)} -> ${r.reward.stack}x ${m.name} @ ${m.value.toFixed(3)} ${book.base}` +
        (pair ? `, busiest pair ${pair.currency} @ ${pair.rate} (${pair.volumePerHour.toFixed(2)}/h)` : ''),
    )
    return { unit: m.value, total: m.value * r.reward.stack, stack: r.reward.stack, pair }
  })
  const best = Math.max(0, ...totals.map((t) => t?.total ?? 0))
  const priced = totals.filter(Boolean).length
  const labels = readings.map((r, i): Label => {
    const t = totals[i]
    if (!t) return { row: r.row, text: '???', tone: 'unknown' }
    // Amount of one item and its unit. The busiest pair only picks the unit:
    // a pair's own rate rests on a few trades and can be far off poe.ninja's
    // value (Thaumaturgic Flux at 0.5 div against a 0.08 div value).
    let each: { amount: number; unit: Unit }
    const pairRate = t.pair && book.rates[t.pair.currency]
    if (t.pair && pairRate) each = { amount: t.unit / pairRate, unit: t.pair.currency }
    else {
      // The total picks the unit ('auto' looks at the total), one item follows it.
      const total = convert(book, t.total, cfg.currency)
      each = { amount: total.amount / t.stack, unit: total.unit }
    }
    const amount = formatAmount(each.amount * t.stack)
    const label: Label = {
      row: r.row,
      text: `${amount} ${UNIT_SHORT[each.unit]}`,
      amount,
      unit: each.unit,
      // Rewards are compared in one currency, whatever each label shows.
      tone: cfg.highlightBest && priced > 1 && t.total === best ? 'best' : 'normal',
    }
    if (cfg.showUnit && t.stack > 1) label.sub = `${formatAmount(each.amount)} ea`
    return label
  })
  return { labels, log }
}

/** Label font size in frame px: one size for every row, from the frame
 *  height (the game UI scales with it), so taller rows do not get bigger labels. */
export function labelSize(height: number): number {
  return Math.max(11, Math.round(height * 0.015))
}

/** The labels as an SVG over a `width` x `height` frame (frame px). The labels
 *  line up right of the plates, each centred on its row's text line. `caption`
 *  (the league) goes in small print above the first label; while `busy`, a
 *  turning arrow is before it. */
export function renderSvg(
  labels: Label[],
  width: number,
  height: number,
  measure: Measure,
  caption?: string,
  icons?: Partial<Record<Unit, string>>,
  busy = false,
): string {
  const parts: string[] = []
  const gapX = Math.round(height * 0.045)
  const size = labelSize(height)
  const subSize = Math.round(size * 0.78)
  const padX = Math.round(size * 0.55)
  const boxH = Math.round(size * 1.7)
  const radius = Math.round(size * 0.38)
  const iconSize = Math.round(size * 1.15)
  const iconGap = Math.round(size * 0.25)
  const subGap = Math.round(size * 0.5)
  const top = (l: Label) => Math.round((l.row.textY0 + l.row.textY1) / 2 - boxH / 2)
  // The plates of one list share their right edge, but each is measured on
  // its own and can come out a few px off: start every label at the rightmost.
  const x = Math.max(...labels.map((l) => l.row.x1)) + gapX
  if (caption && labels.length) {
    const capSize = Math.max(10, Math.round(size * 0.72))
    const base = top(labels[0]) - Math.round(capSize * 0.45)
    if (busy) parts.push(turning(x + capSize * 0.5, base - capSize * 0.36, capSize * 0.42))
    parts.push(
      `<text x="${x + (busy ? Math.round(capSize * 1.4) : 0)}" y="${base}" font-family="${FONT}" font-size="${capSize}" fill="#c8a96e" ` +
        `stroke="rgba(23,24,33,0.92)" stroke-width="${Math.max(2, Math.round(capSize / 4))}" paint-order="stroke">${esc(caption)}</text>`,
    )
  }
  for (const l of labels) {
    const icon = l.unit && l.amount ? icons?.[l.unit] : undefined
    const mainText = icon ? l.amount! : l.text
    const unitText = icon && l.unit ? UNIT_SHORT[l.unit] : ''
    const textW = measure(mainText, size, true)
    const unitW = unitText ? iconGap + measure(unitText, size, true) : 0
    const mainW = icon ? textW + iconGap + iconSize + unitW : textW
    const subW = l.sub ? measure(l.sub, subSize, false) + subGap : 0
    const w = Math.round(mainW + subW + padX * 2)
    const y = top(l)
    const color = TONE_COLOR[l.tone]
    const border = TONE_BORDER[l.tone]
    const fill = TONE_FILL[l.tone]
    const base = y + boxH / 2 + size * 0.35
    parts.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${boxH}" rx="${radius}" fill="${fill}" stroke="${border}" stroke-width="${Math.max(1, Math.round(size / 9))}"/>`,
      `<text x="${x + padX}" y="${base}" font-family="${FONT}" font-size="${size}" font-weight="700" fill="${color}">${esc(mainText)}</text>`,
    )
    if (icon) {
      const iconX = Math.round(x + padX + textW + iconGap)
      parts.push(
        `<image href="${esc(icon)}" x="${iconX}" y="${Math.round(y + (boxH - iconSize) / 2)}" width="${iconSize}" height="${iconSize}" preserveAspectRatio="xMidYMid meet"/>`,
        `<text x="${iconX + iconSize + iconGap}" y="${base}" font-family="${FONT}" font-size="${size}" font-weight="700" fill="${color}">${esc(unitText)}</text>`,
      )
    }
    if (l.sub) {
      const divX = Math.round(x + padX + mainW + subGap * 0.5)
      parts.push(
        `<line x1="${divX}" y1="${Math.round(y + boxH * 0.24)}" x2="${divX}" y2="${Math.round(y + boxH * 0.76)}" stroke="rgba(56,56,77,0.85)" stroke-width="1"/>`,
        `<text x="${x + padX + mainW + subGap}" y="${base}" font-family="${FONT}" font-size="${subSize}" fill="#9e9480">${esc(l.sub)}</text>`,
      )
    }
  }
  return svg(width, height, parts)
}
