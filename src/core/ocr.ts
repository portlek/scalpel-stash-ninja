/** Text recognition with tesseract.js. */

import type Tesseract from 'tesseract.js'
import { createWorker } from 'tesseract.js'
import type { Rgba } from './image'

/** Recognises one line; resolves to the raw text. */
export type Ocr = (img: Rgba) => Promise<string>

// Crops carry no DPI; without one tesseract guesses (and warns) per call.
const DPI = { user_defined_dpi: '300' }
/** Tesseract settings for a line of text. */
export const LINE_PARAMS = { ...DPI, tessedit_pageseg_mode: '7' } as const
/** Tesseract settings for a line of digits. PSM 13 (raw line) reads lone
 *  digits that the line and word modes drop. */
export const DIGIT_PARAMS = { ...DPI, tessedit_pageseg_mode: '13', tessedit_char_whitelist: '0123456789' } as const

/** Wraps a configured tesseract worker. `encode` turns an image into
 *  something the worker accepts (a canvas in the browser, a PNG under Node). */
export function tesseractOcr(worker: Tesseract.Worker, encode: (img: Rgba) => Tesseract.ImageLike | Promise<Tesseract.ImageLike>): Ocr {
  let queue: Promise<unknown> = Promise.resolve()
  const run = async (img: Rgba) => (await worker.recognize(await encode(img))).data.text
  return (img) => {
    const p = queue.then(() => run(img))
    queue = p.catch(() => undefined)
    return p
  }
}

/** Spreads calls over several engines: each call goes to the least busy one. */
export function ocrPool(engines: Ocr[]): Ocr {
  const load = engines.map(() => 0)
  return async (img) => {
    let i = 0
    for (let j = 1; j < engines.length; j++) if (load[j] < load[i]) i = j
    load[i]++
    try {
      return await engines[i](img)
    } finally {
      load[i]--
    }
  }
}

function toCanvas(img: Rgba): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = img.width
  canvas.height = img.height
  const g = canvas.getContext('2d')!
  const image = g.createImageData(img.width, img.height)
  image.data.set(img.data)
  g.putImageData(image, 0, 0)
  return canvas
}

/** A pool of at most `most` workers for the browser, started on first use (the
 *  first run downloads the OCR engine and English data from jsDelivr; the
 *  browser caches them after that). A failed start is tried again next time. */
export class LazyOcr {
  private pool: Promise<Ocr> | null = null

  constructor(
    private readonly params: typeof LINE_PARAMS | typeof DIGIT_PARAMS,
    private readonly most: number,
  ) {}

  /** Whether it is loaded: the first time that is a download. */
  ready = false

  get(): Promise<Ocr> {
    if (!this.pool) {
      const n = Math.max(1, Math.min(this.most, (navigator.hardwareConcurrency || 2) - 1))
      this.pool = Promise.all(
        Array.from({ length: n }, async () => {
          const worker = await createWorker('eng', 1)
          await worker.setParameters(this.params as never)
          return tesseractOcr(worker, toCanvas)
        }),
      ).then(ocrPool)
      this.pool.then(
        () => (this.ready = true),
        () => (this.pool = null),
      )
    }
    return this.pool
  }
}

/** Shown while an engine is not ready yet. */
export const LOADING_OCR = 'Loading the text reader… (the first time it is downloaded)'

/** For lines of text, in every window that has some. */
export const lineOcr = new LazyOcr(LINE_PARAMS, 3)
