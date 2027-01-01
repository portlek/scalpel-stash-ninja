/** Which of the game windows the plugin prices is open. */

import type { Capture, Frame } from './core/capture'
import type { Box, Rgba } from './core/image'
import { findTiles } from './exchange/tiles'
import type { Shift } from './core/shift'
import { findGrid, type Grid } from './ritual/grid'
import { findList, type List, listPart } from './runes/rows'
import { type Covered, findBrightSouls, findCovered, findSouls, type Souls } from './souls/find'
import { recognised } from './stash/calibrate'
import type { IconGroup } from './stash/identify'
import { findPanels, type Panels } from './stash/panels'

export type Found =
  | { window: 'ritual'; frame: Frame; grid: Grid }
  /** `part` of the frame holds `list`. `otherwise`: the few rows found may be the game world's; if they name no
   *  item, these panels are what is open. */
  | { window: 'runes'; frame: Frame; part: Rgba; list: List; otherwise: Panels | null }
  | { window: 'exchange'; frame: Frame; tiles: Box[] }
  | { window: 'souls'; frame: Frame; souls: Souls }
  /** The Well of Souls with a tooltip over its choices, or else these panels. */
  | { window: 'covered'; frame: Frame; covered: Covered; otherwise: Panels | null }
  | { window: 'stash'; frame: Frame; panels: Panels }
  /** `note`: why the panels were not found, for the log. */
  | { window: null; frame: Frame; note: string }

/** So many rows are the Runeshape Combinations list for sure. The game world,
 *  and the odd stash tab, can have a patch or two that look like one. */
const SURE_ROWS = 3

/** What `frame` shows, and whether that is beyond doubt. `shift`: what the
 *  display does to the colours, as found before. */
export function look(frame: Frame, icons: IconGroup[], withInventory: boolean, shift: Shift | null = null): { found: Found; sure: boolean } {
  // Quick, and first: the panels' reader takes the Ritual window's rewards for
  // items in the stash.
  const grid = findGrid(frame.img)
  if (grid) return { found: { window: 'ritual', frame, grid }, sure: true }

  const tiles = findTiles(frame.img)
  if (tiles.length) return { found: { window: 'exchange', frame, tiles }, sure: true }

  // Before the panels: the item in the Well lies on the same navy as those in a stash.
  const souls = findSouls(frame.img)
  if (souls) return { found: { window: 'souls', frame, souls }, sure: true }

  const panels = findPanels(frame.img, icons, withInventory, shift)
  const items = panels.stash.items.length
  const known = items && recognised(panels.picture, panels.stash, panels.icons)
  const stash: Found = { window: 'stash', frame, panels }
  // The list is where the stash is, so a stash rules it out, and looking for
  // the list, which takes the longest, can be saved.
  if (known && known * 2 >= items) return { found: stash, sure: true }

  const part = listPart(frame.img)
  const list = findList(part)
  const { rows } = list
  if (rows.length >= SURE_ROWS) return { found: { window: 'runes', frame, part, list, otherwise: null }, sure: true }
  // After the list: its rows are evenly spaced too, and as white in so bright a picture.
  const bright = findBrightSouls(frame.img)
  if (bright) return { found: { window: 'souls', frame, souls: bright }, sure: true }
  const any = items + panels.inventory.items.length > 0
  const covered = findCovered(frame.img)
  if (covered) return { found: { window: 'covered', frame, covered, otherwise: any ? panels : null }, sure: false }
  if (rows.length && !known) return { found: { window: 'runes', frame, part, list, otherwise: any ? panels : null }, sure: false }
  if (any) return { found: stash, sure: false }
  return { found: { window: null, frame, note: panels.note }, sure: false }
}

/** Frames looked at before nothing is taken for an answer, and the wait
 *  between them: a window may still be opening. */
const TRIES = 3
const WAIT_MS = 60

/** The open window, or null when no frame could be captured (the game is not
 *  focused). */
export async function findWindow(
  capture: Pick<Capture, 'next'>,
  icons: IconGroup[],
  withInventory: boolean,
  shift: Shift | null = null,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<Found | null> {
  let last: Found | null = null
  for (let tries = 1; tries <= TRIES; tries++) {
    if (tries > 1) await wait(WAIT_MS)
    const frame = await capture.next()
    if (!frame) break
    const { found, sure } = look(frame, icons, withInventory, shift)
    last = found
    if (sure) break
    if (!found.window) continue
    // A frame can be half drawn, and the Ritual window behind the missing part
    // of it be taken for a stash: only another one tells.
    const again = found.window === 'stash' ? await capture.next() : null
    const grid = again && findGrid(again.img)
    return again && grid ? { window: 'ritual', frame: again, grid } : found
  }
  return last
}

/** Everything, for the log when no window was found. */
export const wholeFrame = (img: Rgba) => ({ x: 0, y: 0, w: img.width, h: img.height })
