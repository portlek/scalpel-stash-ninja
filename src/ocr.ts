/** Digit recognition with tesseract.js, for the stack sizes. */

import type Tesseract from 'tesseract.js'
import type { DigitReader } from './count'
import type { Rgba } from './signature'

/** Tesseract settings for one line of digits. PSM 13 (raw line) reads lone
 *  digits that the line and word modes drop. */
export const DIGIT_PARAMS = {
  tessedit_pageseg_mode: '13',
  tessedit_char_whitelist: '0123456789',
  // Crops carry no DPI; without one tesseract guesses (and warns) per call.
  user_defined_dpi: '300',
} as const

/** Wraps a configured tesseract worker. `encode` turns an image into
 *  something the worker accepts (a canvas in the browser, a PNG under Node). */
export function tesseractReader(
  worker: Tesseract.Worker,
  encode: (img: Rgba) => Tesseract.ImageLike | Promise<Tesseract.ImageLike>,
): DigitReader {
  let queue: Promise<unknown> = Promise.resolve()
  const run = async (img: Rgba) => (await worker.recognize(await encode(img))).data.text
  return (img) => {
    const p = queue.then(() => run(img))
    queue = p.catch(() => undefined)
    return p
  }
}

/** Spreads calls over several readers: each call goes to the least busy one. */
export function readerPool(readers: DigitReader[]): DigitReader {
  const load = readers.map(() => 0)
  return async (img) => {
    let i = 0
    for (let j = 1; j < readers.length; j++) if (load[j] < load[i]) i = j
    load[i]++
    try {
      return await readers[i](img)
    } finally {
      load[i]--
    }
  }
}
