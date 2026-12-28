/** What the module of each game window gets to read it and draw its prices:
 *  one press of the hotkey. */

import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import type { Capture, Frame } from './core/capture'
import type { Box } from './core/image'
import type { PriceBook } from './core/prices'
import type { ShiftMemory } from './core/shift'
import type { Config } from './settings'

export interface Session {
  ctx: ScalpelPluginContext
  cfg: Config
  capture: Capture
  /** What the display does to the colours, as found before. */
  shift: ShiftMemory
  /** What the prices are drawn on: the game window in CSS px. */
  layer: HTMLElement
  /** The prices, and a line about them for the log. */
  prices: Promise<{ book: PriceBook; about: string }>
  /** False once the overlay was closed or the hotkey pressed again: nothing
   *  may be drawn any more. */
  current(): boolean
  /** Removes everything drawn, and gives the mouse back to the game. */
  clear(): void
  /** Replaces everything drawn with an SVG in px of a picture with `scale` px per CSS px. */
  showSvg(markup: string, scale: number): SVGSVGElement
  /** Says what is being done, until the prices are there. */
  busy(text: string): Promise<void>
  /** Adds a warning near the top left. */
  warn(text: string): void
}

/** What a reading saw, for the plugin's log. */
export interface Report {
  log: string[]
  frame: Frame
  /** The parts of the frame that were read. */
  areas: Box[]
}

export const ms = (t: number) => `${Math.round(t)} ms`
