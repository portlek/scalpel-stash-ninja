/** Draws again while results come in: at once, but not for every one of them. */

import { painted } from './status'

const EVERY_MS = 120

export interface Redraw {
  /** There is something new to draw. */
  ask(): void
  /** For a reading that keeps the page busy: lets it paint what was drawn. */
  breathe(): Promise<void>
  /** Nothing more is drawn, not even what is waiting. */
  stop(): void
}

export function redraw(draw: () => void, every = EVERY_MS, paint: () => Promise<void> = painted): Redraw {
  let last = -Infinity
  let timer: ReturnType<typeof setTimeout> | undefined
  let unseen = false
  let stopped = false
  const now = () => {
    clearTimeout(timer)
    timer = undefined
    last = performance.now()
    unseen = true
    draw()
  }
  return {
    ask() {
      if (stopped) return
      const left = last + every - performance.now()
      if (left <= 0) now()
      else timer ??= setTimeout(now, left)
    },
    async breathe() {
      if (!unseen || stopped) return
      unseen = false
      await paint()
    },
    stop() {
      stopped = true
      clearTimeout(timer)
    },
  }
}
