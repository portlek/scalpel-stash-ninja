/** Finding the three choices, on drawn lines. */
import { expect, it } from 'vitest'
import { lineImage, locate } from '../../src/souls/choices'
import { onItem } from '../../src/souls/read'

function frame(rows: number[], color = [155, 168, 110]) {
  const width = 800,
    height = 450
  const data = new Uint8ClampedArray(width * height * 4)
  for (const top of rows) {
    for (let y = top; y < top + 10; y++)
      for (let x = 226; x <= 394; x += 4) data.set([...color, 255], (y * width + x) * 4)
  }
  return { width, height, data }
}
it('groups wrapped text, and reads isolated lines without mutating the capture', () => {
  const image = frame([202, 218, 275, 340])
  const choices = locate(image)!
  expect(choices.map((c) => c.lines.length)).toEqual([2, 1, 1])
  const original = image.data.slice()
  const crop = lineImage(image, choices[0].lines[0])
  expect(crop.height).toBe(64)
  expect(crop.width).toBeGreaterThan(400)
  expect(crop.data.some((v, i) => i % 4 < 3 && v < 80)).toBe(true)
  expect(image.data.every((v, i) => v === original[i])).toBe(true)
})
it('knows when the cursor is on the item above the choices', () => {
  const choices = locate(frame([210, 275, 340]))!
  expect(onItem({ x: 310, y: 100 }, choices)).toBe(true)
  expect(onItem({ x: 310, y: 215 }, choices)).toBe(false)
  expect(onItem({ x: 100, y: 100 }, choices)).toBe(false)
})
it('ignores short, neutral and ambiguous groups', () => {
  expect(locate(frame([210, 275]))).toBeNull()
  expect(locate(frame([210, 275, 340], [180, 180, 180]))).toBeNull()
  expect(locate(frame([145, 210, 275, 340]))).toBeNull()
})
it('retains short wrapped lines over a lighter panel without accepting isolated bright rows', () => {
  const image = frame([210, 275, 330, 348])
  for (const y of [343, 344, 358, 359, 360, 361]) {
    for (let x = 226; x <= 394; x++) image.data.set([70, 70, 70, 255], (y * image.width + x) * 4)
  }
  expect(locate(image)?.map((choice) => choice.lines.length)).toEqual([1, 1, 2])
  expect(locate(frame([190, 208, 226, 273, 340]))?.map((choice) => choice.lines.length)).toEqual([3, 1, 1])
})
