/** Draws the prices: a label on every reward, and the box that lists them
 *  between the Ritual window and the inventory. Sizes are in CSS px. */

import { COLOR, el, FONT } from '../core/draw'
import type { Box } from '../core/image'
import { type Currency, formatValue, type PriceBook } from '../core/prices'
import { type Grid, COLS } from './grid'
import { label } from './label'
import type { Reward } from './rewards'
import { type Summary, summarize } from './summary'

/** Where the inventory panel starts, from the window's right edge, and how far
 *  the Ritual window's frame reaches past its grid (as fractions of the height). */
const INVENTORY = 886 / 1440
const FRAME = 52 / 1440
/** Rows listed at most, in both lists; the rest are added up in one line. */
const ROWS_SHOWN = 20

/** Shown while the window is read, above its title, which the reading does not
 *  look at: a capture may include it. `center` is the window's middle in CSS px. */
export function drawPending(layer: HTMLElement, center: number): void {
  const box = el(
    `position:absolute;left:${center}px;top:9%;transform:translateX(-50%);display:flex;align-items:center;gap:8px;white-space:nowrap;` +
      `padding:6px 12px;border-radius:4px;background:rgba(14,14,16,0.92);border:1px solid ${COLOR.rich};color:${COLOR.rich};font:600 14px/1.4 ${FONT}`,
  )
  const spinner = el(`width:12px;height:12px;border-radius:50%;border:2px solid rgba(255,211,107,0.25);border-top-color:${COLOR.rich}`)
  // Runs on the compositor, so it keeps turning while the reading is busy.
  spinner.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: 700, iterations: Infinity })
  box.append(spinner, el('', 'Reading the rewards…'))
  layer.append(box)
}

export interface ViewOptions {
  /** Frame px per CSS px, and the frame's size in frame px. */
  scale: number
  width: number
  height: number
  book: PriceBook
  currency: Currency
  /** Small print on the box (the league). */
  caption: string
}

export function drawLabels(layer: HTMLElement, rewards: Reward[], o: ViewOptions): void {
  const size = Math.max(10, (0.0095 * o.height) / o.scale)
  for (const r of rewards) {
    const { text, kind } = label(r, o.book, o.currency)
    const { x, y, w, h } = r.box
    layer.append(
      el(
        `position:absolute;left:${(x + w / 2) / o.scale}px;top:${(y + h) / o.scale}px;transform:translate(-50%,-100%);white-space:nowrap;` +
          `padding:0 3px;border-radius:3px;background:rgba(10,10,14,0.85);color:${COLOR[kind]};font:${kind === 'rich' ? 700 : 600} ${size}px/1.35 ${FONT}`,
        text,
      ),
    )
  }
}

/** Draws the box and returns its place, for the overlay to take the mouse
 *  there: the rewards to choose from first, then the deferred ones. */
export function drawSummary(layer: HTMLElement, rewards: Reward[], grid: Grid, o: ViewOptions): Box | null {
  if (!summarize(rewards, o.book).rows.length) return null
  const { scale, height, width } = o
  const size = Math.max(11, (0.0108 * height) / scale)

  // Between the window's frame and the inventory; never past the screen.
  const left = (grid.x + COLS * grid.pitch + FRAME * height) / scale
  const right = (width - INVENTORY * height) / scale
  const wide = Math.max(size * 17, Math.min(size * 25, right - left - size))
  const x = Math.max(0, Math.min(left + size * 0.5, width / scale - wide))
  const box = el(
    `position:absolute;left:${x}px;top:${grid.y / scale}px;width:${wide}px;box-sizing:border-box;padding:${size * 0.6}px ${size * 0.7}px;` +
      `border:1px solid #3a3d44;border-radius:${size * 0.4}px;background:rgba(14,14,16,0.92);color:${COLOR.text};font:400 ${size}px/1.6 ${FONT};pointer-events:auto`,
  )
  box.append(el(`color:${COLOR.dim};font-size:0.85em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis`, `Stash Ninja · ${o.caption}`))
  const parts = [
    { title: 'Not deferred', of: rewards.filter((r) => !r.deferred) },
    { title: 'Deferred', of: rewards.filter((r) => r.deferred) },
  ].filter((p) => p.of.length)
  const lists = parts.map((p) => ({ title: p.title, s: summarize(p.of, o.book) }))
  lists.forEach(({ title, s }, i) => {
    // A list may take the rows the other one leaves.
    const other = lists[1 - i]?.s.rows.length ?? 0
    const shown = Math.max(ROWS_SHOWN / 2, ROWS_SHOWN - other)
    const part = el(i ? `margin-top:${size * 0.6}px;padding-top:${size * 0.3}px;border-top:2px solid rgba(255,255,255,0.3)` : '')
    drawList(part, layer, title, s, shown, o)
    box.append(part)
  })
  layer.append(box)
  return { x, y: grid.y / scale, w: box.offsetWidth, h: box.offsetHeight }
}

function drawList(part: HTMLElement, layer: HTMLElement, title: string, s: Summary, shown: number, o: ViewOptions): void {
  const { scale, book, currency } = o
  const price = (v: number) => formatValue(book, v, currency)
  part.append(el(`color:${COLOR.rich};font-size:1.15em;font-weight:700`, `${title} ${price(s.total)}`))
  const missing = [s.unpriced && `${s.unpriced} without a price`, s.unknown && `${s.unknown} not recognised`].filter(Boolean)
  if (missing.length) part.append(el(`color:${COLOR.dim}`, missing.join(' · ')))

  const divine = book.rates.divine ?? Infinity
  for (const row of s.rows.slice(0, shown)) {
    const line = el(
      `display:flex;gap:0.6em;margin:0 -0.4em;padding:0 0.4em;border-top:1px solid rgba(255,255,255,0.09);white-space:nowrap;${row.grey ? 'opacity:0.6' : ''}`,
    )
    line.append(
      el(`flex:none;width:5em;font-weight:600;color:${row.value >= divine ? COLOR.rich : COLOR.text}`, (row.guess ? '≥ ' : '') + price(row.value)),
      el('overflow:hidden;text-overflow:ellipsis', (row.count > 1 ? `${row.count}x ` : '') + row.name),
    )
    // Hovering a row outlines its rewards in the window.
    const marks = row.rewards.map(({ box: b }) =>
      el(
        `display:none;position:absolute;left:${b.x / scale}px;top:${b.y / scale}px;width:${b.w / scale}px;height:${b.h / scale}px;box-sizing:border-box;` +
          `border:2px solid ${COLOR.rich};border-radius:4px;background:rgba(255,211,107,0.16)`,
      ),
    )
    layer.append(...marks)
    const hover = (on: boolean) => {
      line.style.background = on ? 'rgba(255,255,255,0.08)' : ''
      for (const m of marks) m.style.display = on ? '' : 'none'
    }
    line.addEventListener('mouseenter', () => hover(true))
    line.addEventListener('mouseleave', () => hover(false))
    part.append(line)
  }
  const rest = s.rows.slice(shown)
  if (rest.length) {
    part.append(el(`border-top:1px solid rgba(255,255,255,0.09);color:${COLOR.dim}`, `${rest.length} more, ${price(rest.reduce((n, r) => n + r.value, 0))} together`))
  }
}
