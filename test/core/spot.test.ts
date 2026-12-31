import { expect, it } from 'vitest'
import { inside, placeAt, validSpots } from '../../src/core/spot'

const frame = { width: 2560, height: 1440 }

it('keeps the box in the window, its top left corner first', () => {
  expect(inside(-20, 2000, 400, 300, frame)).toEqual({ x: 0, y: 1140 })
  expect(inside(100, 50, 3000, 1600, frame)).toEqual({ x: 0, y: 0 })
})

it('puts the box where it was dragged to, in any resolution', () => {
  const place = () => ({ x: 1, y: 2 })
  expect(placeAt(undefined, frame, place)(400, 300)).toEqual({ x: 1, y: 2 })
  const at = placeAt({ x: 0.5, y: 0.25 }, frame, place)
  expect(at(400, 300)).toEqual({ x: 1280, y: 360 })
  expect(at(2000, 300)).toEqual({ x: 560, y: 360 })
  expect(placeAt({ x: 0.5, y: 0.25 }, { width: 1920, height: 1080 }, place)(400, 300)).toEqual({ x: 960, y: 270 })
})

it('knows places that make sense', () => {
  expect(validSpots({})).toBe(true)
  expect(validSpots({ stash: { x: 0, y: 1 }, ritual: { x: 0.2, y: 0.3 } })).toBe(true)
  for (const bad of [null, [], 'left', { stash: null }, { stash: { x: 2, y: 0 } }, { stash: { x: NaN, y: 0 } }, { bank: { x: 0, y: 0 } }]) expect(validSpots(bad)).toBe(false)
})
