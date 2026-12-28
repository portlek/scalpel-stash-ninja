/** Pixels and rectangles. No canvas, so all of it runs under Node too. */

export interface Rgba {
  width: number
  height: number
  /** RGBA, row by row. */
  data: Uint8ClampedArray | Uint8Array
}

/** A rectangle in px. */
export interface Box {
  x: number
  y: number
  w: number
  h: number
}

export function crop(img: Rgba, { x, y, w, h }: Box): Rgba {
  const out = new Uint8ClampedArray(w * h * 4)
  for (let r = 0; r < h; r++) {
    const src = ((y + r) * img.width + x) * 4
    out.set(img.data.subarray(src, src + w * 4), r * w * 4)
  }
  return { width: w, height: h, data: out }
}

/** Bilinear resize. */
export function resize(img: Rgba, w: number, h: number): Rgba {
  const out = new Uint8ClampedArray(w * h * 4)
  const fx = img.width / w
  const fy = img.height / h
  for (let y = 0; y < h; y++) {
    const sy = Math.max(0, (y + 0.5) * fy - 0.5)
    const y0 = Math.min(img.height - 1, Math.floor(sy))
    const y1 = Math.min(img.height - 1, y0 + 1)
    const ty = sy - y0
    for (let x = 0; x < w; x++) {
      const sx = Math.max(0, (x + 0.5) * fx - 0.5)
      const x0 = Math.min(img.width - 1, Math.floor(sx))
      const x1 = Math.min(img.width - 1, x0 + 1)
      const tx = sx - x0
      const a = (y0 * img.width + x0) * 4
      const b = (y0 * img.width + x1) * 4
      const c = (y1 * img.width + x0) * 4
      const d = (y1 * img.width + x1) * 4
      const o = (y * w + x) * 4
      for (let k = 0; k < 3; k++) {
        const top = img.data[a + k] * (1 - tx) + img.data[b + k] * tx
        const bot = img.data[c + k] * (1 - tx) + img.data[d + k] * tx
        out[o + k] = top * (1 - ty) + bot * ty
      }
      out[o + 3] = 255
    }
  }
  return { width: w, height: h, data: out }
}
