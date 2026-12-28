/** Hovering the rows of a list drawn as SVG highlights what they stand for. */

import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'

/** Marks what `wireHover` looks for: the list's box, each of its rows (a rect
 *  first), and the highlight each row shows. */
export const HOVER = {
  box: 'data-summary',
  row: 'data-row',
  highlight: 'data-highlight',
  /** Fill of a hovered row. */
  rowFill: 'rgba(255,255,255,0.08)',
}

/** The overlay leaves the mouse to the game everywhere but over the list.
 *  `scale`: px of the SVG per CSS px. */
export function wireHover(ctx: ScalpelPluginContext, svg: SVGSVGElement, scale: number): void {
  const box = svg.querySelector(`[${HOVER.box}]`)
  if (!box) return
  const css = (attr: string) => Number(box.getAttribute(attr)) / scale
  ctx.setInteractiveRegion({ x: css('x'), y: css('y'), width: css('width'), height: css('height') })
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
