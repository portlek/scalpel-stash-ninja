/** Whether a reward was deferred: the game then draws an emblem in its bottom
 *  right corner. (The frame around it comes only in the next Ritual.) */

import type { Box } from '../core/image'
import type { SummedImage } from '../core/signature'

/** Side of the emblem's picture in px, and the emblem in it: 0 dark, 9 bright.
 *  Averaged from the screenshots in testdata/. */
const N = 12
const EMBLEM =
  '232224321153122257762143213366588433127757758852166877778472274786687374273886689365272835737465174766766474046628835673016724625733544775657423'
/** Its left, top and side, in cells from the reward's bottom right corner. */
const LEFT = 0.385
const TOP = 0.395
const SIDE = 0.36
/** Px at 1440p tried around its place. */
const SHIFT = 3
/** How alike it must be. In testdata/, emblems are 0.85 or more alike, and
 *  other corners 0.28 at most. */
const ALIKE = 0.6

/** Without its brightness and contrast: the emblem is gold, or grey. */
function normalize(v: number[]): number[] {
  const mean = v.reduce((a, b) => a + b, 0) / v.length
  const size = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0)) || 1
  return v.map((x) => (x - mean) / size)
}

const emblem = normalize([...EMBLEM].map(Number))

/** `height` is that of the frame. */
export function isDeferred(img: SummedImage, box: Box, pitch: number, height: number): boolean {
  const shift = Math.max(1, Math.round((SHIFT * height) / 1440))
  const side = SIDE * pitch
  const alike = (dx: number, dy: number) => {
    const s = img.signature(box.x + box.w - LEFT * pitch + dx, box.y + box.h - TOP * pitch + dy, side, side, N)
    const grey = Array.from({ length: N * N }, (_, k) => 0.3 * s[k * 3] + 0.59 * s[k * 3 + 1] + 0.11 * s[k * 3 + 2])
    return normalize(grey).reduce((sum, v, k) => sum + v * emblem[k], 0)
  }
  // Its own place first: that is where it nearly always is.
  if (alike(0, 0) >= ALIKE) return true
  for (let dy = -shift; dy <= shift; dy++) for (let dx = -shift; dx <= shift; dx++) if (alike(dx, dy) >= ALIKE) return true
  return false
}
