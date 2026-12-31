/** The mouse on a list drawn as SVG: hovering a row highlights what it stands
 *  for, a click on a column sorts, and the list can be dragged by its band. */

import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import type { Box } from './image'
import { inside, type Spot } from './spot'

/** Marks what `wireHover` looks for: the list's box, each of its rows (a rect
 *  first), and the highlight each row shows. */
export const HOVER = {
  box: 'data-summary',
  /** All that moves with the box, and what it is dragged by. */
  panel: 'data-panel',
  grip: 'data-grip',
  row: 'data-row',
  highlight: 'data-highlight',
  /** The name of a column that sorts the list (a rect first). */
  sort: 'data-sort',
  /** Fill of a hovered row. */
  rowFill: 'rgba(255,255,255,0.08)',
}

export interface ListEvents {
  /** Which column was clicked. */
  onSort?(by: string): void
  /** Where the list was dragged to. */
  onMove?(to: Spot): void
}

/** The overlay leaves the mouse to the game everywhere but over the list.
 *  `scale`: px of the SVG per CSS px. */
export function wireHover(ctx: ScalpelPluginContext, svg: SVGSVGElement, scale: number, on: ListEvents = {}): void {
  const box = svg.querySelector(`[${HOVER.box}]`)
  if (!box) return
  const px = (attr: string) => Number(box.getAttribute(attr))
  const at = { x: px('x'), y: px('y'), w: px('width'), h: px('height') }
  const takeMouse = ({ x, y, w, h }: Box) => ctx.setInteractiveRegion({ x: x / scale, y: y / scale, width: w / scale, height: h / scale })
  takeMouse(at)
  if (on.onMove) wireDrag(svg, scale, at, takeMouse, on.onMove)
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
  for (const column of svg.querySelectorAll<SVGGElement>(`[${HOVER.sort}]`)) {
    const area = column.querySelector('rect')
    column.addEventListener('mouseenter', () => area?.setAttribute('fill', HOVER.rowFill))
    column.addEventListener('mouseleave', () => area?.setAttribute('fill', 'transparent'))
    // Not 'click': while results come in, the list can be drawn anew before the button is up.
    column.addEventListener('mousedown', (e) => {
      if (e.button === 0) on.onSort?.(column.getAttribute(HOVER.sort)!)
    })
  }
}

/** Lets the box at `at` be dragged. `takeMouse` sets where the overlay gets the mouse. */
function wireDrag(svg: SVGSVGElement, scale: number, at: Box, takeMouse: (area: Box) => void, onMove: (to: Spot) => void): void {
  const panel = svg.querySelector<SVGGElement>(`[${HOVER.panel}]`)
  const grip = svg.querySelector<SVGElement>(`[${HOVER.grip}]`)
  if (!panel || !grip) return
  const frame = svg.viewBox.baseVal
  let now = { x: at.x, y: at.y }
  grip.addEventListener('pointerdown', (down) => {
    if (down.button !== 0) return
    down.preventDefault()
    const from = now
    // All of the window: a fast mouse is ahead of the box, and outside the area
    // it would be the game's.
    takeMouse({ x: 0, y: 0, w: frame.width, h: frame.height })
    grip.setPointerCapture(down.pointerId)
    const move = (e: PointerEvent) => {
      if (e.pointerId !== down.pointerId) return
      // The button was let go where the overlay did not see it.
      if (!(e.buttons & 1)) return end(e)
      now = inside(from.x + (e.clientX - down.clientX) * scale, from.y + (e.clientY - down.clientY) * scale, at.w, at.h, frame)
      panel.setAttribute('transform', `translate(${now.x - at.x} ${now.y - at.y})`)
    }
    const end = (e: PointerEvent) => {
      if (e.pointerId !== down.pointerId) return
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      // Closed meanwhile: the mouse is the game's again.
      if (svg.isConnected) takeMouse({ ...at, ...now })
      if (now.x !== from.x || now.y !== from.y) onMove({ x: now.x / frame.width, y: now.y / frame.height })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  })
}
