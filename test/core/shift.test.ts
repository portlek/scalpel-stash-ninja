import { describe, expect, it } from 'vitest'
import { ShiftMemory } from '../../src/core/shift'

function memory(stored?: unknown) {
  const data = new Map<string, unknown>(stored === undefined ? [] : [['shift', stored]])
  let writes = 0
  const storage = {
    get: async (k: string) => data.get(k) ?? null,
    set: async (k: string, v: unknown) => {
      writes++
      data.set(k, v)
    },
  } as never
  return { m: new ShiftMemory(storage), data, writes: () => writes }
}

describe('ShiftMemory', () => {
  it('keeps what was found for the next start', async () => {
    const a = memory()
    expect(await a.m.get()).toBeNull()
    await a.m.set({ gain: 3 })
    expect(await memory(a.data.get('shift')).m.get()).toEqual({ gain: 3 })
  })
  it('does not write the same shift again', async () => {
    const a = memory({ gain: 3 })
    await a.m.set({ gain: 3.03 })
    expect(a.writes()).toBe(0)
    await a.m.set({ gain: 4 })
    await a.m.set(null)
    expect(a.writes()).toBe(2)
    expect(await a.m.get()).toBeNull()
  })
  it('ignores what makes no sense', async () => {
    for (const bad of [3, 'x', {}, { gain: 0 }, { gain: 'x' }, { curve: [[1], [2], [3]] }]) expect(await memory(bad).m.get()).toBeNull()
  })
})
