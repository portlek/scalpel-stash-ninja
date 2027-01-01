/** The item panels open in a frame: the stash, the inventory, or both. */

import type { Rgba } from '../core/image'
import { curveOf, type Shift } from '../core/shift'
import type { Ui } from '../core/spot'
import { applyCurve, type Curve, undoGain } from '../core/tone'
import { asDrawn, calibrate, type Calibration, type Find, recognised, TRUSTED, trueColours } from './calibrate'
import { type Cells, findItems, panelRect } from './detect'
import { iconsThroughGain } from './hdr'
import { type IconGroup, identify } from './identify'
import { findInventory, inventoryRect, uiOf } from './inventory'

export interface Panels extends Omit<Calibration, 'cells'> {
  /** The item cells to read in `img`; no items where a panel is closed. */
  stash: Cells
  inventory: Cells
  /** The interface they were found in. */
  ui: Ui
}

/** The panels' cells in the frame `cal` reads. */
function inFrame(cal: Calibration, ui: Ui, cells: Partial<Pick<Panels, 'stash' | 'inventory'>>): Panels {
  const { cells: own, ...rest } = cal
  const area = panelRect(cal.img.width, cal.img.height, ui)
  return { ...rest, ui, stash: cells.stash ?? findItems(cal.img, area, own.navy, undefined, ui), inventory: cells.inventory ?? findInventory(cal.img, own.navy, ui) }
}

/** With the stash closed, the game world shows in its place, and dark blue
 *  patches of it can pass for items: with items in the inventory, the stash
 *  counts as open when one of its items is recognised. */
function withoutWorld(p: Panels): Panels {
  if (!p.inventory.items.length || p.stash.items.some((box) => identify(p.picture, box, p.stash.cell, p.icons).group)) return p
  return { ...p, stash: { ...p.stash, items: [] } }
}

/** `img` with a `known` shift undone; null when that is not its shift: the item
 *  background must come out as the game draws it, and items be recognised. */
function byKnown(img: Rgba, icons: IconGroup[], known: Shift, withInventory: boolean, ui: Ui): Panels | null {
  const byGain = 'gain' in known
  const back = byGain ? undoGain(known.gain) : null
  const curve: Curve = back ? [back, back, back] : curveOf(known as { curve: number[][] })
  const mapped = applyCurve(img, curve)
  const stash = findItems(mapped, panelRect(img.width, img.height, ui), undefined, undefined, ui)
  const inventory = withInventory ? findInventory(mapped, undefined, ui) : { ...stash, items: [] }
  const seen = byGain ? iconsThroughGain(icons, known.gain) : icons
  const p = withoutWorld({
    img: mapped, picture: byGain ? img : mapped, curve, icons: seen, white: Math.min(255, ...curve.map((c) => c[255])), shift: known, note: '', stash, inventory, ui,
  })
  const open = [p.stash, p.inventory].filter((c) => c.items.length)
  if (!open.length || !open.every((c) => trueColours(mapped, c))) return null
  const n = open.reduce((sum, c) => sum + recognised(p.picture, c, seen), 0)
  const all = open.reduce((sum, c) => sum + c.items.length, 0)
  // Gear is not recognised in any colours.
  if (n < 0.3 * all) return null
  return { ...p, note: `colours as last time (${byGain ? `${known.gain.toFixed(2)} times as bright` : 'a fitted curve'}): ${n}/${all} recognised` }
}

/**
 * The items of the stash and, `withInventory`, of the inventory in `img`, with
 * the frame's colour shift undone when it has one (see calibrate). The shift
 * is the same all over the frame, so it is fitted on one panel, whichever
 * gets more items recognised. `known` is the shift found before, if any.
 */
export function findPanels(img: Rgba, icons: IconGroup[], withInventory: boolean, known: Shift | null = null): Panels {
  const ui = uiOf(img)
  const area = panelRect(img.width, img.height, ui)
  // A frame that shows the colours as they are needs no shift, known or not.
  const drawn = (cells: Cells) => trueColours(img, cells)
  const find: Find = (frame, navy) => findItems(frame, area, navy, undefined, ui)
  const quickly = () => (known && !drawn(find(img)) ? byKnown(img, icons, known, withInventory, ui) : null)
  const none: Cells = { items: [], cell: 0, navy: { rg: 0, b0: 0, b1: 0, gap: 0 } }
  if (!withInventory) {
    const quick = quickly()
    if (quick) return quick
    const cal = calibrate(img, icons, area, find)
    return inFrame(cal, ui, { stash: cal.cells, inventory: none })
  }
  const inventory = findInventory(img, undefined, ui)
  if (drawn(inventory)) return withoutWorld(inFrame(asDrawn(img, icons, inventory), ui, { inventory }))

  const quick = quickly()
  if (quick) return quick
  const cal = calibrate(img, icons, area, find)
  const byStash = inFrame(cal, ui, { stash: cal.cells })
  if (cal.cells.items.length && !cal.note) return byStash
  const score = (p: Panels) => recognised(p.picture, p.stash, p.icons) + recognised(p.picture, p.inventory, p.icons)
  const n = score(byStash)
  if (n && n >= TRUSTED * (byStash.stash.items.length + byStash.inventory.items.length)) return withoutWorld(byStash)
  const own = calibrate(img, icons, inventoryRect(img.width, img.height, ui), (frame, navy) => findInventory(frame, navy, ui))
  if (!own.cells.items.length) return withoutWorld(byStash)
  const byInventory = inFrame(own, ui, { inventory: own.cells })
  return withoutWorld(score(byInventory) > n ? byInventory : byStash)
}
