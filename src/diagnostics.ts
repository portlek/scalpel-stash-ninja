/** What the last reading saw, kept in the plugin's own storage on this
 *  computer, to find out afterwards why something was not recognised. */

import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { developerMode } from './core/host'
import type { Box, Rgba } from './core/image'

export const STORAGE_LAST_LOG = 'lastLog'
/** Developer mode only. */
export const STORAGE_LAST_FRAME = 'lastFrame'

export interface LastLog {
  at: number
  log: string[]
}

/** The parts of the last capture that were read, as the plugin saw them. */
export interface LastFrame {
  at: number
  /** The whole captured frame's size. */
  width: number
  height: number
  /** An image data URL, or missing when the frame was too large to store. */
  image?: string
  /** Its colours are not exactly the capture's: it was too large otherwise. */
  lossy?: boolean
  skipped?: string
}

/** Plugin storage holds at most 5 MB in all. */
const FRAME_MAX_CHARS = 3_500_000

/** Keeps the log and, in developer mode, the `areas` of the capture: in their
 *  places, the rest left black, so the reading can be run again on it. */
export async function saveReading(ctx: ScalpelPluginContext, log: string[], img: Rgba, areas: Box[]): Promise<void> {
  const at = Date.now()
  await ctx.storage.set(STORAGE_LAST_LOG, { at, log } satisfies LastLog)
  if (!(await developerMode())) return
  const canvas = document.createElement('canvas')
  canvas.width = Math.min(img.width, Math.ceil(Math.max(...areas.map((a) => a.x + a.w))))
  canvas.height = Math.min(img.height, Math.ceil(Math.max(...areas.map((a) => a.y + a.h))))
  const g = canvas.getContext('2d')!
  g.fillRect(0, 0, canvas.width, canvas.height)
  const image = g.createImageData(img.width, img.height)
  image.data.set(img.data)
  for (const a of areas) g.putImageData(image, 0, 0, Math.floor(a.x), Math.floor(a.y), Math.ceil(a.w), Math.ceil(a.h))
  // Chromium encodes WebP losslessly at quality 1.
  const exact = [canvas.toDataURL('image/webp', 1), canvas.toDataURL('image/png')].sort((a, b) => a.length - b.length)[0]
  const lossy = exact.length > FRAME_MAX_CHARS
  const url = lossy ? canvas.toDataURL('image/webp', 0.9) : exact
  const meta = { at, width: img.width, height: img.height }
  const frame: LastFrame = url.length > FRAME_MAX_CHARS ? { ...meta, skipped: `${url.length} chars` } : { ...meta, image: url, ...(lossy && { lossy }) }
  await ctx.storage.set(STORAGE_LAST_FRAME, frame)
}
