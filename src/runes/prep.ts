/** Turns the text on a reward's plate into what tesseract reads best: black on white. */

import type { Rgba } from '../core/image'

/** The letters are dark on light parchment: how dark each pixel is (255 minus
 *  its brightest channel) is stretched from `lo` to `hi` to full contrast. */
const INK = { lo: 90, hi: 200 }

export function ocrPrep(img: Rgba): Rgba {
  const n = img.width * img.height
  const dark = new Uint8Array(n)
  const hist = new Uint32Array(256)
  for (let i = 0; i < n; i++) {
    const o = i * 4
    dark[i] = 255 - Math.max(img.data[o], img.data[o + 1], img.data[o + 2])
    hist[dark[i]]++
  }
  const percentile = (p: number) => {
    let acc = 0
    for (let v = 0; v < 256; v++) if ((acc += hist[v]) >= p * n) return v
    return 255
  }
  // `lo` is raised to this crop's own background and `hi` lowered to its
  // strongest ink, so thin anti-aliased letters still come out black.
  const lo = Math.max(INK.lo, percentile(0.6) + 8)
  const hi = Math.max(lo + 20, Math.min(INK.hi, percentile(0.985)))
  const out = new Uint8ClampedArray(n * 4)
  for (let i = 0; i < n; i++) {
    const t = Math.min(1, Math.max(0, (dark[i] - lo) / (hi - lo)))
    const o = i * 4
    out[o] = out[o + 1] = out[o + 2] = 255 - t * 255
    out[o + 3] = 255
  }
  return { width: img.width, height: img.height, data: out }
}
