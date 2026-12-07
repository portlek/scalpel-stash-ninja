/**
 * Icon signatures: an item icon (or a stash cell) shrunk to a small RGB square.
 * The build script (scripts/build-icons.ts) and the plugin both use this file,
 * so a stash cell is reduced exactly the way the reference icons were. It has
 * no imports, which lets Node run the build script on it directly.
 */

/** Signature side length in pixels. */
export const SIG = 16

/** The navy background PoE draws behind an item in the stash. Icons are
 *  composited onto it, since their transparent parts show it in game. */
export const ITEM_BG: [number, number, number] = [2, 2, 29]

export interface Rgba {
  width: number
  height: number
  /** RGBA, row-major. */
  data: Uint8ClampedArray | Uint8Array
}

/** Area-averaged RGB signature of the `w` x `h` box at (`x`, `y`) of `img`,
 *  `SIG` x `SIG` pixels. Transparent pixels are blended onto `ITEM_BG`. */
export function signature(img: Rgba, x = 0, y = 0, w = img.width, h = img.height): Uint8Array {
  const out = new Uint8Array(SIG * SIG * 3)
  const sx = w / SIG
  const sy = h / SIG
  for (let j = 0; j < SIG; j++) {
    const y0 = y + j * sy
    const y1 = y0 + sy
    for (let i = 0; i < SIG; i++) {
      const x0 = x + i * sx
      const x1 = x0 + sx
      let r = 0
      let g = 0
      let b = 0
      let wsum = 0
      for (let py = Math.floor(y0); py < Math.ceil(y1); py++) {
        if (py < 0 || py >= img.height) continue
        const wy = Math.min(py + 1, y1) - Math.max(py, y0)
        for (let px = Math.floor(x0); px < Math.ceil(x1); px++) {
          if (px < 0 || px >= img.width) continue
          const wgt = wy * (Math.min(px + 1, x1) - Math.max(px, x0))
          if (wgt <= 0) continue
          const o = (py * img.width + px) * 4
          const a = img.data[o + 3] / 255
          r += wgt * (img.data[o] * a + ITEM_BG[0] * (1 - a))
          g += wgt * (img.data[o + 1] * a + ITEM_BG[1] * (1 - a))
          b += wgt * (img.data[o + 2] * a + ITEM_BG[2] * (1 - a))
          wsum += wgt
        }
      }
      const o = (j * SIG + i) * 3
      if (wsum > 0) {
        out[o] = Math.round(r / wsum)
        out[o + 1] = Math.round(g / wsum)
        out[o + 2] = Math.round(b / wsum)
      }
    }
  }
  return out
}

/** Whether signature pixel (`i`, `j`) is compared. The stack size is printed
 *  in the top-left corner of a cell, over the icon, so that corner is skipped. */
export function compared(i: number, j: number): boolean {
  return !(j < SIG * 0.4 && i < SIG * 0.7)
}

/** Weight of colour (hue) differences against brightness differences. Many
 *  exchange items share a shape and differ only in colour (essences, runes),
 *  so colour counts double. */
const CHROMA = 2

/** Root-mean-square difference over the compared pixels (0 = equal), in an
 *  opponent colour space: brightness, red-green and yellow-blue. */
export function distance(a: Uint8Array, b: Uint8Array): number {
  let sum = 0
  let n = 0
  for (let j = 0; j < SIG; j++) {
    for (let i = 0; i < SIG; i++) {
      if (!compared(i, j)) continue
      const o = (j * SIG + i) * 3
      const ar = a[o]
      const ag = a[o + 1]
      const ab = a[o + 2]
      const br = b[o]
      const bg = b[o + 1]
      const bb = b[o + 2]
      const dy = (ar + ag + ab - br - bg - bb) / 3
      const d1 = ar - ag - (br - bg)
      const d2 = (ar + ag) / 2 - ab - ((br + bg) / 2 - bb)
      sum += dy * dy + CHROMA * (d1 * d1 + d2 * d2)
      n++
    }
  }
  return Math.sqrt(sum / n)
}

export function toBase64(sig: Uint8Array): string {
  let s = ''
  for (const v of sig) s += String.fromCharCode(v)
  return btoa(s)
}

export function fromBase64(b64: string): Uint8Array {
  const s = atob(b64)
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}
