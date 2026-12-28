/** The item panels open in a frame: the stash, the inventory, or both. */

import type { Rgba } from '../core/image'
import { asDrawn, calibrate, type Calibration, recognised, TRUSTED, trueColours } from './calibrate'
import { type Cells, findItems, panelRect } from './detect'
import { type IconGroup, identify } from './identify'
import { findInventory, inventoryRect } from './inventory'

export interface Panels extends Omit<Calibration, 'cells'> {
  /** The item cells to read in `img`; no items where a panel is closed. */
  stash: Cells
  inventory: Cells
}

/** The panels' cells in the frame `cal` reads. */
function inFrame(cal: Calibration, cells: Partial<Pick<Panels, 'stash' | 'inventory'>>): Panels {
  const { cells: own, ...rest } = cal
  const area = panelRect(cal.img.width, cal.img.height)
  return { ...rest, stash: cells.stash ?? findItems(cal.img, area, own.navy), inventory: cells.inventory ?? findInventory(cal.img, own.navy) }
}

/** With the stash closed, the game world shows in its place, and dark blue
 *  patches of it can pass for items: with items in the inventory, the stash
 *  counts as open when one of its items is recognised. */
function withoutWorld(p: Panels): Panels {
  if (!p.inventory.items.length || p.stash.items.some((box) => identify(p.picture, box, p.stash.cell, p.icons).group)) return p
  return { ...p, stash: { ...p.stash, items: [] } }
}

/**
 * The items of the stash and, `withInventory`, of the inventory in `img`, with
 * the frame's colour shift undone when it has one (see calibrate). The shift
 * is the same all over the frame, so it is fitted on one panel, whichever
 * gets more items recognised.
 */
export function findPanels(img: Rgba, icons: IconGroup[], withInventory: boolean): Panels {
  const none: Cells = { items: [], cell: 0, navy: { rg: 0, b0: 0, b1: 0, gap: 0 } }
  if (!withInventory) {
    const cal = calibrate(img, icons)
    return inFrame(cal, { stash: cal.cells, inventory: none })
  }
  const inventory = findInventory(img)
  if (trueColours(img, inventory)) return withoutWorld(inFrame(asDrawn(img, icons, inventory), { inventory }))

  const cal = calibrate(img, icons)
  const byStash = inFrame(cal, { stash: cal.cells })
  if (cal.cells.items.length && !cal.note) return byStash
  const score = (p: Panels) => recognised(p.picture, p.stash, p.icons) + recognised(p.picture, p.inventory, p.icons)
  const n = score(byStash)
  if (n && n >= TRUSTED * (byStash.stash.items.length + byStash.inventory.items.length)) return withoutWorld(byStash)
  const own = calibrate(img, icons, inventoryRect(img.width, img.height), findInventory)
  if (!own.cells.items.length) return withoutWorld(byStash)
  const byInventory = inFrame(own, { inventory: own.cells })
  return withoutWorld(score(byInventory) > n ? byInventory : byStash)
}
