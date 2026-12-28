import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Pair, PairLookup } from '../../src/core/pairs'
import { redraw } from '../../src/core/redraw'

describe('redraw', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('draws the first result at once and gathers the next ones', () => {
    const draw = vi.fn()
    const r = redraw(draw, 100)
    r.ask()
    expect(draw).toHaveBeenCalledTimes(1)
    r.ask()
    r.ask()
    expect(draw).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(100)
    expect(draw).toHaveBeenCalledTimes(2)
    vi.advanceTimersByTime(500)
    expect(draw).toHaveBeenCalledTimes(2)
  })
  it('draws nothing once stopped, not even what was waiting', () => {
    const draw = vi.fn()
    const r = redraw(draw, 100)
    r.ask()
    r.ask()
    r.stop()
    r.ask()
    vi.advanceTimersByTime(500)
    expect(draw).toHaveBeenCalledTimes(1)
  })
  it('waits for a painting only after a drawing', async () => {
    const paint = vi.fn(async () => undefined)
    const r = redraw(() => undefined, 100, paint)
    await r.breathe()
    r.ask()
    await r.breathe()
    await r.breathe()
    expect(paint).toHaveBeenCalledTimes(1)
  })
})

describe('PairLookup', () => {
  const pairs: Pair[] = [{ currency: 'divine', rate: 1, volumePerHour: 1 }]
  afterEach(() => void vi.unstubAllGlobals())
  const host = (exchangeDetails: (name: string) => Promise<unknown>) => vi.stubGlobal('window', { api: { exchangeDetails } })

  it('looks each name up once, a few at a time, and takes more meanwhile', async () => {
    let open = 0
    let most = 0
    const asked: string[] = []
    host(async (name) => {
      asked.push(name)
      most = Math.max(most, ++open)
      await new Promise((r) => setTimeout(r, 2))
      open--
      return { name, pairs }
    })
    const got: string[] = []
    const lookup: PairLookup = new PairLookup((name) => {
      got.push(name)
      if (name === 'n0') lookup.add('late')
    })
    for (let i = 0; i < 20; i++) for (const twice of [i, i]) lookup.add(`n${twice}`)
    await lookup.done()
    expect(asked).toHaveLength(21)
    expect([...got].sort()).toEqual([...asked].sort())
    expect(most).toBe(8)
  })
  it('gives null for what fails, and asks for no more once unwanted', async () => {
    host(async () => Promise.reject(new Error('offline')))
    const got: unknown[] = []
    const lookup = new PairLookup((_, p) => got.push(p), () => got.length < 1)
    for (let i = 0; i < 20; i++) lookup.add(`n${i}`)
    await lookup.done()
    expect(got.length).toBeLessThanOrEqual(8)
    expect(got.every((p) => p === null)).toBe(true)
  })
})
