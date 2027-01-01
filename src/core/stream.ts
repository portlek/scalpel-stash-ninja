/**
 * Frames of the game window from a desktop media stream, like Scalpel's
 * whiteboard mirrors. The capture runs on Chromium's capture
 * threads, not on Scalpel's main process: `ctx.captureGameWindow` takes a
 * full-screen thumbnail there (~400 ms at 1080p), which stalls the mouse hook
 * Scalpel runs on that process, so the cursor freezes.
 *
 * Uses the host's `window.api.screen` bridge, which the published SDK does not
 * type; when it is missing or the stream fails, capture.ts falls back to
 * `ctx.captureGameWindow`.
 */

import type { Rgba } from './image'

interface SourceInfo {
  sourceId: string
  /** Game client size in CSS px. */
  gameSize: { w: number; h: number }
}

interface ScreenApi {
  getGameWindowSource(): Promise<SourceInfo | null>
  onSourceInvalidated?(cb: () => void): () => void
}

/** Frames taller than this are scaled down; up to 1600 px the stack sizes
 *  stay large enough to read. */
const MAX_HEIGHT = 1600

/** How long to wait for the first frame, and for another one. */
const FIRST_FRAME_MS = 3000
const NEXT_FRAME_MS = 200

let cached: SourceInfo | null = null
let watching = false

function screenApi(): ScreenApi | null {
  const api = (window as unknown as { api?: { screen?: Partial<ScreenApi> } }).api?.screen
  return api?.getGameWindowSource ? (api as ScreenApi) : null
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))])
}

/** The game's client area. */
export interface Frame {
  img: Rgba
  /** Frame px per game CSS px. */
  scale: number
}

export interface GameStream {
  /** The next frame, or null when nothing new came. */
  next(): Promise<Frame | null>
  close(): void
}

/** Starts capturing the game's client area; null if the stream is unavailable. */
export async function openStream(): Promise<GameStream | null> {
  const api = screenApi()
  if (!api || !navigator.mediaDevices?.getUserMedia) return null
  if (!watching && api.onSourceInvalidated) {
    watching = true
    api.onSourceInvalidated(() => (cached = null))
  }
  // Resolving the source lists windows on Scalpel's main process: do it once.
  const info = cached ?? (await api.getGameWindowSource().catch(() => null))
  if (!info) return null

  let stream: MediaStream
  try {
    stream = await withTimeout(
      navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: info.sourceId } },
      } as unknown as MediaStreamConstraints),
      FIRST_FRAME_MS,
    )
  } catch {
    cached = null // the window may have been recreated: resolve it again next time
    return null
  }
  cached = info

  const video = document.createElement('video') as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number }
  const canvas = document.createElement('canvas')
  const close = () => {
    video.srcObject = null
    for (const t of stream.getTracks()) t.stop()
  }
  /** Resolves with a decoded frame, not just metadata. */
  const decoded = () =>
    new Promise<void>((resolve) => {
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(() => resolve())
      else video.addEventListener('loadeddata', () => resolve(), { once: true })
    })
  const grab = (): Frame | null => {
    const fw = video.videoWidth
    const fh = video.videoHeight
    if (!fw || !fh) return null
    // A windowed game's frame includes its borders and title bar: keep the
    // client area (borders equal left, right and bottom; the title bar on top).
    const dpr = window.devicePixelRatio || 1
    const cw = Math.min(Math.round(info.gameSize.w * dpr), fw)
    const ch = Math.min(Math.round(info.gameSize.h * dpr), fh)
    // In whole px: half a one would blur the frame, and with it the thin
    // strokes of the tier marks and stack sizes.
    const border = Math.max(0, Math.floor((fw - cw) / 2))
    const k = Math.min(1, MAX_HEIGHT / ch)
    canvas.width = Math.round(cw * k)
    canvas.height = Math.round(ch * k)
    const { width, height } = canvas
    const g = canvas.getContext('2d', { willReadFrequently: true })
    if (!g) return null
    g.drawImage(video, border, Math.max(0, fh - ch - border), cw, ch, 0, 0, width, height)
    return { img: { width, height, data: g.getImageData(0, 0, width, height).data }, scale: width / info.gameSize.w }
  }

  let started = false
  return {
    async next() {
      try {
        if (started) {
          if (!video.requestVideoFrameCallback) return null
          await withTimeout(decoded(), NEXT_FRAME_MS)
        } else {
          started = true
          video.muted = true
          video.srcObject = stream
          await withTimeout(video.play(), FIRST_FRAME_MS)
          await withTimeout(decoded(), FIRST_FRAME_MS)
        }
        return grab()
      } catch {
        return null
      }
    },
    close,
  }
}
