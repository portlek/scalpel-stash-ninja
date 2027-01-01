import { describe, expect, it } from 'vitest'
import { outline } from '../../src/core/draw'
import { homeNear, inside, inventoryEdge, mount, placeAt, stashEdge, validSpots, windowEdges } from '../../src/core/spot'

const frame = { width: 2560, height: 1440 }
const homes = [stashEdge(frame), inventoryEdge(frame), ...windowEdges(frame)]
const place = () => ({ x: 1, y: 2 })

it('keeps the box in the window, its top left corner first', () => {
  expect(inside(-20, 2000, 400, 300, frame)).toEqual({ x: 0, y: 1140 })
  expect(inside(100, 50, 3000, 1600, frame)).toEqual({ x: 0, y: 0 })
})

describe('placeAt', () => {
  it('puts the box where it was dragged to, in any resolution', () => {
    expect(placeAt(undefined, homes, frame, place)(400, 300)).toEqual({ x: 1, y: 2 })
    const at = placeAt({ x: 0.5, y: 0.25 }, homes, frame, place)
    expect(at(400, 300)).toEqual({ x: 1280, y: 360 })
    expect(at(2000, 300)).toEqual({ x: 560, y: 360 })
    expect(placeAt({ x: 0.5, y: 0.25 }, homes, { width: 1920, height: 1080 }, place)(400, 300)).toEqual({ x: 960, y: 270 })
  })
  it('keeps a mounted box flush on its edge when its size changes', () => {
    const at = placeAt({ edge: 'inventory', y: 0.25 }, homes, frame, place)
    expect(at(400, 300)).toMatchObject({ x: 1273, y: 360, on: { side: 'right' } })
    expect(at(500, 300)).toMatchObject({ x: 1173, y: 360 })
    expect(placeAt({ edge: 'after', y: 0 }, homes, frame, place)(400, 300)).toMatchObject({ x: 887, y: 0, on: { side: 'left' } })
    // No room there: in the window, but not drawn as mounted.
    expect(placeAt({ edge: 'inventory', y: 0 }, homes, frame, place)(2000, 300)).toEqual({ x: 0, y: 0 })
    // The window has no such edge.
    expect(placeAt({ edge: 'before', y: 0 }, homes, frame, place)(400, 300)).toEqual({ x: 1, y: 2 })
  })
  it('goes level with what the box is about when it is near that', () => {
    const level = [{ edge: 'after', x: 887, side: 'left', y: 400 } as const]
    expect(placeAt({ edge: 'after', y: 0.25 }, level, frame, place)(400, 300).y).toBe(400)
    expect(placeAt({ edge: 'after', y: 0.1 }, level, frame, place)(400, 300).y).toBe(144)
  })
})

it('mounts the box on the nearest edge in range with room for it', () => {
  const near = (x: number, w = 400) => homeNear(homes, x, w, frame, 60)?.edge
  expect(near(900)).toBe('after')
  expect(near(946)).toBe('after')
  expect(near(947)).toBeUndefined()
  expect(near(1250)).toBe('inventory')
  expect(near(30)).toBe('left')
  expect(near(2120)).toBe('right')
  // Between the two panels of a narrow window the nearer one wins.
  expect(near(900, 770)).toBe('inventory')
  expect(near(0, 1700)).toBe('left')
})

it('goes elsewhere when there is no room on an edge', () => {
  expect(mount(stashEdge(frame), 400, 5, frame, () => 7)).toMatchObject({ x: 887, y: 5, on: { edge: 'after' } })
  expect(mount(stashEdge(frame), 1700, 5, frame, () => 7)).toEqual({ x: 7, y: 5 })
})

it('squares the corners on the side that is mounted', () => {
  expect(outline(0, 0, 100, 50, 6).match(/a/g)).toHaveLength(4)
  expect(outline(0, 0, 100, 50, 6, 'left')).toBe('M0 0H94a6 6 0 0 1 6 6V44a6 6 0 0 1 -6 6H0Z')
  expect(outline(0, 0, 100, 50, 6, 'right')).toBe('M0 6a6 6 0 0 1 6 -6H100V50H6a6 6 0 0 1 -6 -6Z')
})

it('knows places that make sense', () => {
  expect(validSpots({})).toBe(true)
  expect(validSpots({ stash: { x: 0, y: 1 }, ritual: { edge: 'inventory', y: 0.3 } })).toBe(true)
  for (const bad of [null, [], 'left', { stash: null }, { stash: { x: 2, y: 0 } }, { stash: { x: NaN, y: 0 } }, { stash: { edge: 'top', y: 0 } }, { stash: { edge: 'after' } }, { bank: { x: 0, y: 0 } }])
    expect(validSpots(bad)).toBe(false)
})
