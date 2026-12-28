/** Prices the open stash tab and inventory. */

import type { Frame } from '../core/capture'
import { canvasMeasure } from '../core/draw'
import type { Box, Rgba } from '../core/image'
import { DIGIT_PARAMS, LazyOcr, type Ocr } from '../core/ocr'
import { digitTemplates } from '../data'
import { ms, type Report, type Session } from '../session'
import { analyze, summarize } from './analyze'
import { panelRect, stashRight } from './detect'
import { inventoryRect } from './inventory'
import type { Panels } from './panels'
import { HOVER, renderPending, renderPrices, type Section } from './render'

/** Stack sizes are read with the digit templates; OCR only reads the ones they
 *  are unsure of. */
const ocr = new LazyOcr(DIGIT_PARAMS, 2)

/** The parts of a frame that are read. */
export function stashAreas({ width, height }: Rgba, withInventory: boolean): Box[] {
  const r = panelRect(width, height)
  const stash = { x: 0, y: 0, w: stashRight(width, height), h: r.y + r.h }
  return withInventory ? [stash, inventoryRect(width, height)] : [stash]
}

/** Hovering an item row of the summary highlights that item's cells. The
 *  overlay leaves the mouse to the game everywhere but over the summary. */
function wireHover(s: Session, svg: SVGSVGElement, scale: number): void {
  const box = svg.querySelector(`[${HOVER.box}]`)
  if (!box) return
  const css = (attr: string) => Number(box.getAttribute(attr)) / scale
  s.ctx.setInteractiveRegion({ x: css('x'), y: css('y'), width: css('width'), height: css('height') })
  for (const row of svg.querySelectorAll<SVGGElement>(`[${HOVER.row}]`)) {
    const highlight = svg.querySelector<SVGGElement>(`[${HOVER.highlight}="${row.getAttribute(HOVER.row)}"]`)
    const area = row.querySelector('rect')
    row.addEventListener('mouseenter', () => {
      if (highlight) highlight.style.display = ''
      area?.setAttribute('fill', HOVER.rowFill)
    })
    row.addEventListener('mouseleave', () => {
      if (highlight) highlight.style.display = 'none'
      area?.setAttribute('fill', 'transparent')
    })
  }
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

  const { book, about } = await s.prices
  const start = performance.now()
  const log: string[] = panels.note ? [panels.note] : []
  const sections: Section[] = []
  for (const panel of open) {
    const { items: boxes, cell } = panels[panel]
    const a = await analyze(panels.img, { boxes, cell }, panels.icons, book, read, panels.white, digitTemplates(height), panels.picture)
    sections.push({ panel, items: a.items, summary: summarize(a.items), cell })
    log.push(`${panel}: ${a.log[0]}`, ...a.log.slice(1))
  }
  if (!s.current()) return null
  const svg = s.showSvg(
    renderPrices(sections, width, height, canvasMeasure(), {
      book,
      currency: cfg.currency,
      minLabel: cfg.minLabel * (book.rates.exalted ?? 1),
      showUnknown: cfg.showUnknown,
      showSummary: cfg.showSummary,
      caption: s.ctx.getLeague(),
      panelRight: stashRight(width, height),
    }),
    frame.scale,
  )
  wireHover(s, svg, frame.scale)
  const byOcr = sections.flatMap((x) => x.items).filter((i) => i.status !== 'unknown' && i.countBy === 'ocr').length
  return { log: [about, ...log, `analysis ${ms(performance.now() - start)} (stack sizes by OCR: ${byOcr})`], frame, areas: stashAreas(frame.img, cfg.inventory) }
}
