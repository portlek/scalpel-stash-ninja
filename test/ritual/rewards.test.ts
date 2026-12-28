import { describe, expect, it } from 'vitest'
import { readRewards } from '../../src/ritual/rewards'
import type { Rgba } from '../../src/core/image'
import { digitTemplates, ritualIcons } from '../../src/data'
import { ritualFrame as frame } from '../support'

const icons = ritualIcons()

const rewards = (img: Rgba) =>
  readRewards(img, icons, digitTemplates(img.height))?.rewards.map(
    (r) => `${r.col},${r.row} ${r.w}x${r.h} ${r.count}x ${r.grey ? 'grey: ' : ''}${[...new Set(r.items.map((i) => i.name))].join(' / ')}`,
  )

const EXPECTED = [
  '0,0 1x1 1x Idol of the Martyr',
  '0,1 1x1 1x grey: Omen of Dextral Annulment / Omen of Corruption',
  '0,2 1x1 1x Idol of the Sycophant',
  '0,3 1x1 1x Omen of Catalysing Exaltation',
  '0,4 1x1 1x Omen of the Blessed',
  '0,5 1x1 1x Omen of Sinistral Crystallisation',
  '0,6 1x1 1x Omen of Amelioration',
  '0,7 1x1 1x grey: Omen of Sinistral Erasure',
  '0,8 1x1 1x Omen of Sinistral Exaltation',
  "0,9 1x1 1x Arakaali's Gift",
  '1,0 2x3 1x Alkem Eira',
  '1,3 2x2 1x Kaltenhalt',
  "1,5 2x2 1x Atziri's Disdain",
  '1,7 2x2 1x Lochtonial Caress',
  '1,9 1x1 1x Omen of Refreshment',
  '3,0 2x3 1x Bluetongue',
]

/** Fuller, some rewards greyed out: they cost more tribute than there is. */
const EXPECTED_2 = [
  '0,0 1x1 1x Idol of the Martyr',
  '0,1 1x1 1x grey: Omen of Dextral Annulment / Omen of Corruption',
  '0,2 1x1 1x Idol of the Sycophant',
  '0,3 1x1 1x Omen of Catalysing Exaltation',
  '0,4 1x1 1x grey: Omen of Whittling',
  '0,5 1x1 1x Omen of the Blessed',
  '0,6 1x1 1x grey: Omen of Sinistral Crystallisation',
  '0,7 1x1 1x Omen of Amelioration',
  '0,8 1x1 1x grey: Omen of Sinistral Erasure',
  '0,9 1x1 1x Omen of Sinistral Exaltation',
  '1,0 2x2 1x Caged Mammoth',
  "1,2 2x2 1x Painter's Servant",
  '1,4 1x3 1x Grasp of Undeath',
  '1,7 1x1 1x Omen of Amelioration',
  '1,8 1x1 1x Glowswarm',
  "1,9 1x1 1x Ming's Heart",
  '2,4 2x4 1x Shyaba',
  '2,8 1x1 1x Omen of Refreshment',
  '3,0 2x3 1x Necromantle',
]

/** The same first column after a reroll, everything too expensive. */
const EXPECTED_POOR = [
  '0,0 1x1 1x grey: Idol of the Martyr',
  '0,1 1x1 1x grey: Omen of Dextral Annulment / Omen of Corruption',
  '0,2 1x1 1x grey: Idol of the Sycophant',
  '0,3 1x1 1x grey: Omen of Catalysing Exaltation',
  '0,4 1x1 1x grey: Omen of Whittling',
  '0,5 1x1 1x grey: Omen of the Blessed',
  '0,6 1x1 1x grey: Omen of Sinistral Crystallisation',
  '0,7 1x1 1x grey: Omen of Amelioration',
  '0,8 1x1 1x grey: Omen of Sinistral Erasure',
  '0,9 1x1 1x grey: Omen of Sinistral Exaltation',
  '1,0 1x1 1x grey: Omen of Amelioration',
  '1,1 1x4 1x grey: Tangletongue',
  "1,5 2x2 1x grey: Empire's Grasp",
  "1,7 1x1 1x grey: Arakaali's Gift",
  '1,8 1x1 1x grey: Omen of Dextral Exaltation',
  '1,9 1x1 1x grey: Death Rush',
  '2,0 2x4 1x grey: Mist Whisper',
  "2,7 2x2 1x grey: Obern's Bastion",
  "3,4 2x2 1x grey: Empire's Grasp",
  '4,0 2x3 1x grey: Gloomform',
]

/** The favours-live capture is this scene as the plugin got it: its colours
 *  are not quite a screenshot's. */
const EXPECTED_3 = [
  '0,0 1x1 1x Idol of the Martyr',
  '0,1 1x1 1x grey: Omen of Dextral Annulment / Omen of Corruption',
  '0,2 1x1 1x Idol of the Sycophant',
  '0,3 1x1 1x Omen of Catalysing Exaltation',
  '0,4 1x1 1x grey: Omen of Whittling',
  '0,5 1x1 1x grey: Omen of the Blessed',
  '0,6 1x1 1x grey: Omen of Sinistral Crystallisation',
  '0,7 1x1 1x Omen of Amelioration',
  '0,8 1x1 1x grey: Omen of Sinistral Erasure',
  '0,9 1x1 1x Omen of Sinistral Exaltation',
  '1,0 1x1 1x Omen of Amelioration',
  '1,1 2x2 1x Nightwalker',
  "1,3 2x3 1x Geofri's Sanctuary",
  '1,6 2x3 1x The Black Doubt',
  "1,9 1x1 1x Ming's Heart",
  '2,0 1x1 1x Omen of Resurgence',
  '2,9 1x1 1x Omen of Gambling',
  '3,0 2x2 1x Lochtonial Caress',
  '3,2 2x2 1x Black Sun Crest',
  '3,4 2x2 1x Legionstride',
  '3,6 2x3 1x Bristleboar',
]

/** The Eternal Spark is drawn on 2x2 of its 2x3 cells. */
const EXPECTED_POOR_2 = [
  '0,0 1x1 1x grey: Idol of the Martyr',
  '0,1 1x1 1x grey: Omen of Dextral Annulment / Omen of Corruption',
  '0,2 1x1 1x grey: Idol of the Sycophant',
  '0,3 1x1 1x grey: Omen of Catalysing Exaltation',
  '0,4 1x1 1x grey: Omen of the Blessed',
  '0,5 1x1 1x grey: Omen of Sinistral Crystallisation',
  '0,6 1x1 1x grey: Omen of Amelioration',
  '0,7 1x1 1x grey: Omen of Sinistral Erasure',
  '0,8 1x1 1x grey: Omen of Sinistral Exaltation',
  '0,9 1x1 1x grey: Omen of Amelioration',
  '1,0 1x1 1x grey: Omen of Dextral Annulment / Omen of Corruption',
  '1,1 2x3 1x grey: The Rat Cage',
  '1,4 2x3 1x grey: The Eternal Spark',
  '1,7 2x2 1x grey: Wanderlust',
  '1,9 1x1 1x grey: Rondel of Fragility',
  '2,0 1x1 1x grey: Omen of Sinistral Exaltation',
  '3,0 2x2 1x grey: Corona of the Red Sun',
  "3,2 1x3 1x grey: Enezun's Charge",
  '3,5 2x3 1x grey: Necromantle',
]

const EXPECTED_4 = [
  '0,0 1x1 1x Idol of the Martyr',
  '0,1 1x1 1x grey: Omen of Dextral Annulment / Omen of Corruption',
  '0,2 1x1 1x Idol of the Sycophant',
  '0,3 1x1 1x Omen of Catalysing Exaltation',
  '0,4 1x1 1x Omen of the Blessed',
  '0,5 1x1 1x Omen of Sinistral Crystallisation',
  '0,6 1x1 1x Omen of Amelioration',
  '0,7 1x1 1x grey: Omen of Sinistral Erasure',
  '0,8 1x1 1x Omen of Sinistral Exaltation',
  '0,9 1x1 1x Omen of Amelioration',
  '1,0 1x1 1x grey: Omen of Dextral Annulment / Omen of Corruption',
  '1,1 1x1 1x Idol of the Martyr',
  '1,2 2x2 1x Wings of Caelyn',
  '1,4 2x4 1x Widowhail',
  '1,8 2x2 1x Gamblesprint',
  '2,0 1x1 1x Omen of Sinistral Exaltation',
  '2,1 1x1 1x Glowswarm',
  '3,0 2x4 1x Edge of Confluence',
  '3,4 2x2 1x Torchoak Step',
  "3,6 1x1 1x Ming's Heart",
  '3,7 1x1 1x Omen of Refreshment',
  '3,8 1x1 1x Omen of Greater Exaltation',
  '3,9 1x1 1x Omen of Gambling',
  '4,6 1x1 1x Omen of Resurgence',
  '4,7 1x1 1x Omen of Bartering',
  '4,8 1x1 1x Omen of Refreshment',
  '4,9 1x1 1x Omen of Greater Exaltation',
  '5,0 1x1 1x Omen of Bartering',
  '5,1 1x1 1x Omen of Resurgence',
  '5,2 1x1 1x Omen of Bartering',
  '5,3 1x1 1x Omen of Refreshment',
  '5,4 1x1 1x Omen of Resurgence',
  '5,5 1x1 1x Omen of Greater Exaltation',
  '5,6 1x1 1x Omen of Greater Exaltation',
]

describe('deferred rewards', () => {
  // The game puts them first. One deferred just now has no frame yet (1,0 of
  // favours-poor-2).
  const first = (n: number) => Array.from({ length: n }, (_, i) => `${Math.floor(i / 10)},${i % 10}`)
  it.each([
    ['favours-1440p.png', 7],
    ['favours-2-1440p.png', 10],
    ['favours-live-1440p.webp', 11],
    ['favours-poor-1440p.png', 11],
    ['favours-poor-2-1440p.png', 11],
    ['favours-4-1440p.png', 11],
    ['favours-live-2-1440p.webp', 12],
    ['favours-live-3-1440p.webp', 16],
    ['favours-live-4-1440p.webp', 23],
  ])('are told from the others in %s', async (file, n) => {
    for (const height of [1440, 1080]) {
      const read = readRewards(await frame(file, height), icons, digitTemplates(height))
      expect(read?.rewards.filter((r) => r.deferred).map((r) => `${r.col},${r.row}`)).toEqual(first(n))
    }
  })
})

const EXPECTED_5 = [
  '0,0 1x1 1x grey: Idol of the Martyr',
  '0,1 1x1 1x grey: Omen of Dextral Annulment / Omen of Corruption',
  '0,2 1x1 1x grey: Omen of Whittling',
  '0,3 1x1 1x grey: Omen of the Blessed',
  '0,4 1x1 1x grey: Omen of Sinistral Crystallisation',
  '0,5 1x1 1x grey: Omen of Sinistral Erasure',
  '0,6 1x1 1x grey: Idol of the Sycophant',
  '0,7 1x1 1x grey: Omen of Amelioration',
  "0,8 2x1 1x grey: Solerai's Radiance",
  '0,9 1x1 1x Omen of Amelioration',
  '1,0 1x1 1x Omen of the Ancients',
  '1,1 1x1 1x Omen of Catalysing Exaltation',
  '1,2 2x4 1x Rampart Raptor',
  '1,6 2x2 1x Leer Cast',
  '1,9 1x1 1x Omen of Sinistral Exaltation',
  '3,0 2x3 1x Rise of the Phoenix',
  '3,3 2x4 1x The Blood Thorn',
  '3,7 2x3 1x Deathrattle',
]

const EXPECTED_6 = [
  '0,0 1x1 1x Idol of the Martyr',
  '0,1 1x1 1x Omen of Dextral Annulment',
  '0,2 1x1 1x Omen of Whittling',
  '0,3 1x1 1x Omen of the Blessed',
  '0,4 1x1 1x Omen of Sinistral Crystallisation',
  '0,5 1x1 1x Omen of Sinistral Erasure',
  '0,6 1x1 1x Idol of the Sycophant',
  '0,7 1x1 1x Omen of Amelioration',
  "0,8 2x1 1x Solerai's Radiance",
  '0,9 1x1 1x Omen of Amelioration',
  '1,0 1x1 1x Omen of Dextral Annulment',
  '1,1 1x1 1x Omen of the Ancients',
  '1,2 1x1 1x Omen of Catalysing Exaltation',
  '1,3 1x1 1x Omen of Dextral Crystallisation',
  '1,4 1x1 1x Omen of the Blessed',
  '1,5 1x1 1x Idol of the Sycophant',
  '1,6 2x1 1x Headhunter',
  '1,7 1x1 1x Andvarius',
  '1,9 1x1 1x Idol of the Sycophant',
  '2,0 1x1 1x Death Rush',
  '2,1 2x3 1x Blackgleam',
  '2,4 1x1 1x The Everlasting Gaze',
  '2,5 1x1 1x Rondel of Fragility',
  '2,7 2x2 1x Crown of Thorns',
  "2,9 1x1 1x Arakaali's Gift",
  '3,0 1x1 1x Omen of the Ancients',
  '3,4 1x3 1x Lifesprig',
  '4,0 2x4 1x Shiversting',
]

const EXPECTED_7 = [
  '0,0 1x1 1x Omen of Whittling',
  '0,1 1x1 1x Omen of Dextral Crystallisation',
  '0,2 1x1 1x Omen of Dextral Annulment',
  '0,3 1x1 1x Omen of the Blessed',
  '0,4 1x1 1x Omen of Sinistral Crystallisation',
  '0,5 1x1 1x Omen of Sinistral Erasure',
  '0,6 1x1 1x Omen of the Blessed',
  '0,7 1x1 1x Idol of the Sycophant',
  '0,8 1x1 1x Idol of the Sycophant',
  '0,9 1x1 1x Omen of Sinistral Crystallisation',
  '1,0 1x1 1x Omen of Sinistral Crystallisation',
  '1,1 1x1 1x Omen of the Ancients',
  '1,2 1x1 1x Omen of the Ancients',
  "1,3 2x1 1x Solerai's Radiance",
  '1,4 1x1 1x Omen of Amelioration',
  '1,5 1x1 1x Andvarius',
  '1,6 1x1 1x Idol of the Sycophant',
  '1,7 1x1 1x Omen of Sinistral Exaltation',
  '1,8 1x1 1x Omen of Sinistral Exaltation',
  '1,9 1x1 1x Omen of the Ancients',
  '2,0 1x1 1x Omen of Amelioration',
  '2,1 1x1 1x Omen of Amelioration',
  '2,2 1x1 1x Omen of Amelioration',
  '2,4 1x1 1x Idol of the Pharisee',
  '2,5 2x2 1x Blueflame Bracers',
  '2,7 2x2 1x Kaltenhalt',
  '2,9 1x1 1x Omen of Sinistral Exaltation',
  '3,0 2x4 1x Widowhail',
  '3,4 1x1 1x Omen of Dextral Exaltation',
  '3,9 1x1 1x Revered Resin',
  '4,4 2x2 1x Wondertrap',
  "4,6 2x3 1x Edyrn's Tusks",
  '4,9 1x1 1x Omen of Gambling',
  '5,0 2x2 1x Silverthorne',
]

describe('readRewards', () => {
  // Andvarius is a deferred unique of one cell: frame and emblem cover more of it.
  it('reads small deferred uniques', async () => {
    for (const height of [1440, 1080]) expect(rewards(await frame('favours-live-4-1440p.webp', height))).toEqual(EXPECTED_7)
  })

  // Its frame glows red then, and an item the character cannot use is on red.
  it('reads the window while a reward is being deferred', async () => {
    for (const height of [1440, 1080]) expect(rewards(await frame('favours-live-3-1440p.webp', height))).toEqual(EXPECTED_6)
  })

  it('reads a deferred unique, and one the game draws unlike poe.ninja', async () => {
    for (const height of [1440, 1080]) expect(rewards(await frame('favours-live-2-1440p.webp', height))).toEqual(EXPECTED_5)
  })

  it('reads a window with more rewards, one of them picked', async () => {
    expect(rewards(await frame('favours-4-1440p.png', 1440))).toEqual(EXPECTED_4)
  })

  it('reads an item drawn on fewer cells than it takes', async () => {
    expect(rewards(await frame('favours-poor-2-1440p.png', 1440))).toEqual(EXPECTED_POOR_2)
  })

  it.each(['favours-3-1440p.png', 'favours-live-1440p.webp'])('reads %s, a screenshot and what the plugin captures of it', async (file) => {
    expect(rewards(await frame(file, 1440))).toEqual(EXPECTED_3)
  })

  it('takes the cells of an item it does not know for one', async () => {
    const without = icons.filter((i) => i.items[0].name !== 'Nightwalker')
    const read = readRewards(await frame('favours-live-1440p.webp', 1440), without, digitTemplates(1440))
    expect(read?.rewards.filter((r) => !r.items.length)).toMatchObject([{ col: 1, row: 1, w: 2, h: 2 }])
  })

  it.each([1440, 1080])('reads a fuller window at %ip', async (height) => {
    expect(rewards(await frame('favours-2-1440p.png', height))).toEqual(EXPECTED_2)
  })

  it.each([1440, 1080])('reads greyed-out rewards at %ip', async (height) => {
    expect(rewards(await frame('favours-poor-1440p.png', height))).toEqual(EXPECTED_POOR)
  })

  it.each([1440, 1080, 1600])('reads the Ritual window at %ip', async (height) => {
    expect(rewards(await frame('favours-1440p.png', height))).toEqual(EXPECTED)
  })

  it('takes uniques to be on their plain base', async () => {
    for (const file of ['favours-1440p.png', 'favours-2-1440p.png', 'favours-poor-1440p.png']) {
      const read = readRewards(await frame(file, 1440), icons, digitTemplates(1440))
      for (const r of read!.rewards.filter((x) => x.unique)) {
        expect(r.items).toHaveLength(1)
        expect(r.items[0].base).not.toMatch(/^Rune(mastered|forged) /)
      }
    }
  })

  it('finds the window wherever it is sideways', async () => {
    const moved = await frame('favours-1440p.png', 1440, (s) => s.extract({ left: 200, top: 0, width: 1900, height: 1440 }))
    expect(rewards(moved)).toEqual(EXPECTED)
  })

  it('sees no window without one', async () => {
    const without = await frame('favours-1440p.png', 1440, (s) => s.extract({ left: 1300, top: 0, width: 1260, height: 1440 }))
    expect(rewards(without)).toBeUndefined()
  })
})
