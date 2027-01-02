/**
 * Icon signatures: an item icon (or a stash cell) shrunk to a small RGB square.
 * The build script (scripts/build-icons.ts) and the plugin both use this file,
 * so a stash cell is reduced exactly the way the reference icons were. It
 * imports only types, which lets Node run the build script on it directly.
 */

import type { Rgba } from './image'

/** Signature side length in pixels. */
export const SIG = 16
/** Side length the bundled icons are stored at: fine enough to clip an icon's
 *  bright values the way an HDR capture does before averaging it down to a
 *  signature (see hdr.ts). */
export const FINE = 2 * SIG

/** The navy background PoE draws behind an item in the stash. Icons are
 *  composited onto it, since their transparent parts show it in game. */
export const ITEM_BG: [number, number, number] = [2, 2, 29]

/** Area-averaged RGB signature of the `w` x `h` box at (`x`, `y`) of `img`,
 *  `n` x `n` pixels. Transparent pixels are blended onto `ITEM_BG`. */
export function signature(img: Rgba, x = 0, y = 0, w = img.width, h = img.height, n = SIG): Uint8Array {
  const out = new Uint8Array(n * n * 3)
  const sx = w / n
  const sy = h / n
  for (let j = 0; j < n; j++) {
    const y0 = y + j * sy
    const y1 = y0 + sy
    for (let i = 0; i < n; i++) {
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
      const o = (j * n + i) * 3
      if (wsum > 0) {
        out[o] = Math.round(r / wsum)
        out[o + 1] = Math.round(g / wsum)
        out[o + 2] = Math.round(b / wsum)
      }
    }
  }
  return out
}

/** Signatures of many boxes in one part of an opaque image, from sums over it:
 *  the same as `signature` gives, at a cost that does not grow with the box. */
export class SummedImage {
  private readonly x0: number
  private readonly y0: number
  /** Px in a row of the sums: one more than the part is wide. */
  private readonly stride: number
  private readonly rows: number
  /** Per px and colour, the sum over all px above and left of it. */
  private readonly sums: Float64Array

  constructor(img: Rgba, x: number, y: number, w: number, h: number) {
    this.x0 = Math.max(0, Math.floor(x))
    this.y0 = Math.max(0, Math.floor(y))
    const x1 = Math.min(img.width, Math.ceil(x + w))
    const y1 = Math.min(img.height, Math.ceil(y + h))
    this.stride = Math.max(0, x1 - this.x0) + 1
    this.rows = Math.max(0, y1 - this.y0) + 1
    this.sums = new Float64Array(this.stride * this.rows * 3)
    const line = this.stride * 3
    for (let j = 1; j < this.rows; j++) {
      let r = 0
      let g = 0
      let b = 0
      let o = ((this.y0 + j - 1) * img.width + this.x0) * 4
      let s = j * line + 3
      for (let i = 1; i < this.stride; i++, o += 4, s += 3) {
        r += img.data[o]
        g += img.data[o + 1]
        b += img.data[o + 2]
        this.sums[s] = this.sums[s - line] + r
        this.sums[s + 1] = this.sums[s - line + 1] + g
        this.sums[s + 2] = this.sums[s - line + 2] + b
      }
    }
  }

  signature(x: number, y: number, w: number, h: number, n = SIG): Uint8Array {
    const { sums, stride, rows } = this
    const xs = new Float64Array(n + 1)
    const ys = new Float64Array(n + 1)
    for (let i = 0; i <= n; i++) {
      xs[i] = Math.min(Math.max(x + (i * w) / n - this.x0, 0), stride - 1)
      ys[i] = Math.min(Math.max(y + (i * h) / n - this.y0, 0), rows - 1)
    }
    // The sums at the corners of the signature's px, between px in proportion.
    const at = new Float64Array((n + 1) * (n + 1) * 3)
    for (let j = 0, k = 0; j <= n; j++) {
      const iy = Math.min(Math.floor(ys[j]), rows - 2)
      const fy = ys[j] - iy
      for (let i = 0; i <= n; i++) {
        const ix = Math.min(Math.floor(xs[i]), stride - 2)
        const fx = xs[i] - ix
        const a = (iy * stride + ix) * 3
        const c = a + stride * 3
        for (let ch = 0; ch < 3; ch++, k++) {
          at[k] = (sums[a + ch] * (1 - fx) + sums[a + 3 + ch] * fx) * (1 - fy) + (sums[c + ch] * (1 - fx) + sums[c + 3 + ch] * fx) * fy
        }
      }
    }
    const out = new Uint8Array(n * n * 3)
    const line = (n + 1) * 3
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const area = (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j])
        if (!(area > 0)) continue
        const a = j * line + i * 3
        for (let ch = 0; ch < 3; ch++) {
          out[(j * n + i) * 3 + ch] = Math.round((at[a + line + 3 + ch] - at[a + line + ch] - at[a + 3 + ch] + at[a + ch]) / area)
        }
      }
    }
    return out
  }
}

/** A signature from the `FINE` x `FINE` picture of an icon, each value first
 *  taken through `lut` when given. */
export function coarse(fine: Uint8Array, lut?: Uint8Array): Uint8Array {
  const out = new Uint8Array(SIG * SIG * 3)
  const k = FINE / SIG
  for (let j = 0; j < SIG; j++) {
    for (let i = 0; i < SIG; i++) {
      for (let ch = 0; ch < 3; ch++) {
        let sum = 0
        for (let y = 0; y < k; y++) {
          for (let x = 0; x < k; x++) {
            const v = fine[((j * k + y) * FINE + i * k + x) * 3 + ch]
            sum += lut ? lut[v] : v
          }
        }
        out[(j * SIG + i) * 3 + ch] = Math.round(sum / (k * k))
      }
    }
  }
  return out
}

/** Whether signature pixel (`i`, `j`) is compared. The stack size is printed
 *  in the top-left corner of a cell, over the icon, and the tier mark of
 *  Greater and Perfect currency (II, III) in the bottom-right one: both
 *  corners are skipped. */
export function compared(i: number, j: number): boolean {
  return !(j < SIG * 0.4 && i < SIG * 0.7) && !(j >= SIG * 0.68 && i >= SIG * 0.68)
}

/** The pixels compared in a cell that shows a tier mark: the dark box the game
 *  draws behind it covers more of the icon than the corner skipped in every
 *  cell. */
export const BESIDE_MARK: readonly boolean[] = Array.from({ length: SIG * SIG }, (_, k) => {
  const i = k % SIG
  const j = Math.floor(k / SIG)
  return compared(i, j) && !(i >= SIG * 0.54 && j >= SIG * 0.54)
})

/** The pixels compared where a large stack size covers the top of the icon, down
 *  to `share` of its height: the game draws a dark box behind it, and both grow
 *  with the size of its font, which the player sets. */
export const belowNumber = (share: number): readonly boolean[] =>
  Array.from({ length: SIG * SIG }, (_, k) => compared(k % SIG, Math.floor(k / SIG)) && Math.floor(k / SIG) >= SIG * share)

/** Weight of colour (hue) differences against brightness differences. Many
 *  exchange items share a shape and differ only in colour (essences, runes),
 *  so colour counts double. */
const CHROMA = 2

/** The pixels compared unless told otherwise. */
const COMPARED = Array.from({ length: SIG * SIG }, (_, k) => compared(k % SIG, Math.floor(k / SIG)))

/** Difference of pixel `k` of two signatures, in an opponent colour space:
 *  brightness, red-green and yellow-blue. */
function opponent(a: Uint8Array, b: Uint8Array, k: number): [number, number, number] {
  const o = k * 3
  return [
    (a[o] + a[o + 1] + a[o + 2] - b[o] - b[o + 1] - b[o + 2]) / 3,
    a[o] - a[o + 1] - (b[o] - b[o + 1]),
    (a[o] + a[o + 1]) / 2 - a[o + 2] - ((b[o] + b[o + 1]) / 2 - b[o + 2]),
  ]
}

function pixelDiff(a: Uint8Array, b: Uint8Array, k: number): number {
  const o = k * 3
  const r = a[o] - b[o]
  const g = a[o + 1] - b[o + 1]
  const bl = a[o + 2] - b[o + 2]
  const y = (r + g + bl) / 3
  return y * y + CHROMA * ((r - g) ** 2 + ((r + g) / 2 - bl) ** 2)
}

/** Where `s` lies between icons `a` and `b`: 0 at `a`, 1 at `b`, 0.5 as near
 *  to one as to the other. What sets `s` apart from both alike (a glow the
 *  game adds, the tint of a gold-framed slot) does not count, which a ratio
 *  of distances would drown in it. */
export function between(s: Uint8Array, a: Uint8Array, b: Uint8Array): number {
  let num = 0
  let den = 0
  for (let k = 0; k < SIG * SIG; k++) {
    if (!COMPARED[k]) continue
    const p = opponent(s, a, k)
    const q = opponent(b, a, k)
    num += p[0] * q[0] + CHROMA * (p[1] * q[1] + p[2] * q[2])
    den += q[0] * q[0] + CHROMA * (q[1] * q[1] + q[2] * q[2])
  }
  return den > 0 ? num / den : 0.5
}

/** Root-mean-square difference over the pixels `mask` holds (0 = equal). */
export function distance(a: Uint8Array, b: Uint8Array, mask: readonly boolean[] = COMPARED): number {
  let sum = 0
  let n = 0
  for (let k = 0; k < mask.length; k++) {
    if (!mask[k]) continue
    sum += pixelDiff(a, b, k)
    n++
  }
  return n ? Math.sqrt(sum / n) : 0
}

/** The pixels of `mask` where icons `a` and `b` differ most: the top `share`
 *  of them. Runes, soul cores and essences of one family share most of their
 *  picture and differ in a small glyph or tint; this is where. */
export function differences(a: Uint8Array, b: Uint8Array, share: number, mask: readonly boolean[] = COMPARED): boolean[] {
  const diffs: number[] = []
  for (let k = 0; k < SIG * SIG; k++) diffs.push(mask[k] ? pixelDiff(a, b, k) : -1)
  const ranked = diffs.filter((d) => d >= 0).sort((x, y) => y - x)
  const cut = ranked[Math.floor(ranked.length * share)]
  return diffs.map((d) => d > 0 && d >= cut)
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
