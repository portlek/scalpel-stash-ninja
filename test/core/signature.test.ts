import { describe, expect, it } from 'vitest'
import { signature, SummedImage } from '../../src/core/signature'
import { ritualFrame as frame } from '../support'

describe('SummedImage', () => {
  it('gives the signatures of the image itself', async () => {
    const img = await frame('favours-4-1440p.png', 1080)
    const sums = new SummedImage(img, 250, 200, 800, 700)
    for (const [x, y, w, h, n] of [[305.6, 266.4, 53, 53, 16], [410, 300, 106, 211, 16], [333.3, 401.7, 18.9, 18.9, 12]]) {
      const a = signature(img, x, y, w, h, n)
      const b = sums.signature(x, y, w, h, n)
      // Rounding of a half can go either way.
      expect(Math.max(...a.map((v, i) => Math.abs(v - b[i])))).toBeLessThanOrEqual(1)
    }
  })
})
