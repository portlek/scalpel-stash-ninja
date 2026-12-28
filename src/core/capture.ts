/** Pictures of the game window for one press of the hotkey. */

import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { type Frame, type GameStream, openStream } from './stream'

export type { Frame }

export interface Capture {
  /** The next frame, or null when there is no new one. */
  next(): Promise<Frame | null>
  /** As `next`, but starts capturing anew where nothing new came. */
  fresh(): Promise<Frame | null>
  close(): void
}

/** Captures from a media stream, off Scalpel's main process. Without one,
 *  `captureGameWindow` takes a single frame: it stalls that process. No more
 *  frames are taken once `wanted` says no. */
export function openCapture(ctx: ScalpelPluginContext, wanted: () => boolean): Capture {
  let stream: GameStream | null = null
  let streamed = false
  let over = false

  const close = () => {
    stream?.close()
    stream = null
  }
  const open = async (): Promise<Frame | null> => {
    close()
    if (over || !wanted()) return null
    stream = await openStream()
    const frame = (await stream?.next()) ?? null
    if (frame || streamed) {
      streamed = true
      return frame
    }
    over = true
    close()
    const cap = await ctx.captureGameWindow()
    return cap && { img: { width: cap.width, height: cap.height, data: cap.pixels }, scale: cap.scale }
  }
  const next = async () => {
    if (over || !wanted()) return null
    return stream ? stream.next() : open()
  }
  return { next, fresh: async () => (await next()) ?? open(), close }
}
