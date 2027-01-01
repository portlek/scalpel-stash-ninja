/** Prices the open stash tab and inventory. */

import type { Frame } from '../core/capture'
import { currencyIcons } from '../core/currency-icons'
import { canvasMeasure } from '../core/draw'
import { wireHover } from '../core/hover'
import type { Box, Rgba } from '../core/image'
import { DIGIT_PARAMS, LazyOcr, type Ocr } from '../core/ocr'
import { redraw } from '../core/redraw'
import type { Ui } from '../core/spot'
import { digitTemplates } from '../data'
import { ms, type Report, type Session } from '../session'
import { moveBox } from '../settings'
import { analyze, type StashItem, summarize } from './analyze'
import { panelRect, stashRight } from './detect'
import { inventoryRect } from './inventory'
import type { Panels } from './panels'
import { renderPending, renderPrices, type Section } from './render'

/** Stack sizes are read with the digit templates; OCR only reads the ones they
 *  are unsure of. */
const ocr = new LazyOcr(DIGIT_PARAMS, 2)

/** The parts of a frame that are read. */
export function stashAreas({ width, height }: Rgba, withInventory: boolean, ui: Ui): Box[] {
  const r = panelRect(width, height, ui)
  const stash = { x: r.x, y: 0, w: stashRight(width, height, ui) - r.x, h: r.y + r.h }
  return withInventory ? [stash, inventoryRect(width, height, ui)] : [stash]
}

export async function priceStash(s: Session, frame: Frame, panels: Panels): Promise<Report | null> {
  s.capture.close()
  const { cfg } = s
  const { width, height } = frame.img
  const open = (['stash', 'inventory'] as const).filter((p) => panels[p].items.length)
  // The cells come from pixel colours alone: outline them at once while the rest runs.
  s.showSvg(renderPending(open.map((p) => panels[p].items), width, height, 'pricing…'), frame.scale)
  // Loaded in the background, for the stack sizes the templates are unsure of.
  void ocr.get().catch(() => undefined)
  const read: Ocr = (digits) => ocr.get().then((r) => r(digits))

  await s.busy('Pricing the items…')
  const { book, about } = await s.prices
  const start = performance.now()
  const log: string[] = [...(panels.ui === 'controller' ? ['controller interface'] : []), ...(panels.note ? [panels.note] : [])]
  const sections: Section[] = open.map((panel) => ({ panel, items: [], waiting: panels[panel].items, summary: summarize([]), cell: panels[panel].cell }))
  const measure = canvasMeasure()
  const opt = {
    book,
    currency: cfg.currency,
    minLabel: cfg.minLabel * (book.rates.exalted ?? 1),
    showUnknown: cfg.showUnknown,
    showSummary: cfg.showSummary,
    icons: currencyIcons(s.ctx.getPoeVersion()),
    caption: s.ctx.getLeague(),
    panelRight: stashRight(width, height, panels.ui),
    ui: panels.ui,
  }
  const draw = () => {
    if (!s.current()) return
    const svg = s.showSvg(renderPrices(sections, width, height, measure, { ...opt, spots: cfg.boxSpots }), frame.scale)
    wireHover(s.ctx, svg, frame.scale, {
      onMove: (to) => {
        moveBox(s.ctx, cfg, open[0], to)
        draw()
      },
    })
  }
  const drawing = redraw(draw)
  try {
    for (const section of sections) {
      const { items: boxes, cell } = panels[section.panel]
      const got = (item: StashItem) => {
        section.items.push(item)
        section.waiting = section.waiting?.filter((b) => b !== item.box)
        section.summary = summarize(section.items)
        drawing.ask()
      }
      const a = await analyze(panels.img, { boxes, cell }, panels.icons, book, read, panels.white, digitTemplates(height), panels.picture, { got, breathe: drawing.breathe })
      Object.assign(section, { items: a.items, waiting: [], summary: summarize(a.items) })
      log.push(`${section.panel}: ${a.log[0]}`, ...a.log.slice(1))
      if (!s.current()) return null
    }
  } finally {
    drawing.stop()
  }
  if (panels.shift) void s.shift.set(panels.shift).catch(() => undefined)
  draw()
  const byOcr = sections.flatMap((x) => x.items).filter((i) => i.status !== 'unknown' && i.countBy === 'ocr').length
  return { log: [about, ...log, `analysis ${ms(performance.now() - start)} (stack sizes by OCR: ${byOcr})`], frame, areas: stashAreas(frame.img, cfg.inventory, panels.ui) }
}
