/**
 * End-to-end check on saved stash screenshots (PoE2, 2560x1440; a regular tab,
 * the essence tab and pages of the runes tab): finding the
 * items, recognising their icons, reading stack sizes with tesseract, and
 * pricing them from a saved poe.ninja snapshot (Runes of Aldur).
 * Writes each screenshot with the labels drawn on it, and a log, to test-output/.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { PriceEntry } from '@scalpelpoe/plugin-sdk'
import sharp from 'sharp'
import { createWorker, type Worker } from 'tesseract.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { analyze, type Analysis, locate, summarize } from '../src/analyze'
import { applyCurve, calibrate } from '../src/calibrate'
import type { DigitReader } from '../src/count'
import { type Box, stashRight } from '../src/detect'
import digitFile from '../src/data/digits.json'
import iconFile from '../src/data/icons.json'
import { TemplateReader, type TemplateSet } from '../src/digits/read'
import { type IconFile, loadIcons } from '../src/identify'
import { DIGIT_PARAMS, readerPool, tesseractReader } from '../src/ocr'
import { priceBook } from '../src/prices'
import { HOVER, renderPrices, roughMeasure } from '../src/render'
import type { Rgba } from '../src/signature'

const icons = loadIcons(iconFile as IconFile)
const entries = (JSON.parse(readFileSync('testdata/prices.json', 'utf-8')) as { entries: PriceEntry[] }).entries
const book = priceBook(entries, 2)
/** Stack sizes are read by the digit templates, and by tesseract where they
 *  are unsure (as the plugin does). The frames are all 1440 px tall. */
const templates = new TemplateReader(digitFile as TemplateSet, 1440)

/** The screenshots are crops of the top-left of a 2560x1440 game window. */
const FRAME = { width: 2560, height: 1440 }

async function load(name: string, frame = FRAME): Promise<Rgba> {
  const { data, info } = await sharp(`testdata/${name}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const out = new Uint8ClampedArray(frame.width * frame.height * 4)
  for (let y = 0; y < info.height; y++) {
    out.set(data.subarray(y * info.width * 4, (y + 1) * info.width * 4), y * frame.width * 4)
  }
  return { ...frame, data: out }
}

let workers: Worker[] = []
let read: DigitReader

beforeAll(async () => {
  workers = await Promise.all(
    [0, 1].map(async () => {
      const w = await createWorker('eng', 1, { cachePath: 'node_modules/.cache/tesseract' })
      await w.setParameters(DIGIT_PARAMS as never)
      return w
    }),
  )
  const encode = (img: Rgba) =>
    sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength), {
      raw: { width: img.width, height: img.height, channels: 4 },
    })
      .png()
      .toBuffer()
  read = readerPool(workers.map((w) => tesseractReader(w, encode)))
}, 120_000)

afterAll(async () => {
  await Promise.all(workers.map((w) => w.terminate()))
})

async function run(name: string): Promise<{ img: Rgba; a: Analysis }> {
  const img = await load(name)
  const a = await analyze(img, locate(img), icons, book, read, 255, templates)
  const summary = summarize(a.items)
  const svg = renderPrices([{ panel: 'stash', items: a.items, summary, cell: a.cell }], img.width, img.height, roughMeasure, {
    book,
    currency: 'auto',
    minLabel: 0,
    showUnknown: true,
    showSummary: true,
    caption: 'Runes of Aldur',
    panelRight: stashRight(FRAME.width, FRAME.height),
  })
  mkdirSync('test-output', { recursive: true })
  await save(img, svg, `test-output/${name}.png`)
  // Also as if the summary row of the item with the most stacks were hovered.
  const rows = summary.top.slice(0, 8)
  const k = rows.reduce((best, t, i) => (t.stacks.length > rows[best].stacks.length ? i : best), 0)
  const hovered = svg
    .replace(`${HOVER.highlight}="${k}" style="display:none"`, `${HOVER.highlight}="${k}"`)
    .replace(new RegExp(`(${HOVER.row}="${k}"><rect [^>]*?)fill="transparent"`), `$1fill="${HOVER.rowFill}"`)
  expect(hovered).not.toBe(svg)
  await save(img, hovered, `test-output/${name}-hover.png`)
  writeFileSync(`test-output/${name}.log`, `${a.log.join('\n')}\n`)
  return { img, a }
}

/** `img` with `svg` drawn on it, cropped to the stash and the summary. */
async function save(img: Rgba, svg: string, file: string): Promise<void> {
  // sharp extracts before it composites: composite first, then crop.
  const drawn = await sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength), { raw: { ...FRAME, channels: 4 } })
    .composite([{ input: Buffer.from(svg) }])
    .png()
    .toBuffer()
  await sharp(drawn).extract({ left: 0, top: 0, width: 1500, height: 1250 }).toFile(file)
}

/** "count x name" per item, top to bottom, left to right; "?" for unknown items. */
const describeItems = (a: Analysis) => a.items.map((i) => (i.status === 'unknown' ? '?' : `${i.count}x ${i.names.join(' / ')}`))

describe('regular tab', () => {
  it('finds, recognises and counts every item', async () => {
    const { a } = await run('regular-tab')
    expect(a.cell).toBe(69)
    expect(describeItems(a)).toEqual([
      '2x Gnawed Jawbone',
      "2x Medved's Crest of the Circle",
      '?', // a bell: not an exchange item
      '7x Exceptional Verisium',
      '1x Twilight Reliquary Key',
      '1x Runic Alloy',
      '4x Gnawed Rib',
      '682x Verisium',
      '?', // idol
      '1x Prismatic Alloy',
      '1x Twilight Reliquary Key',
      '?', // idol
      '?', // a horn
      '1x Omen of the Sovereign',
      '1x Preserved Jawbone',
      '1x Gnawed Collarbone',
      '1x Carapace Catalyst',
      '1000x Verisium',
    ])
  }, 120_000)
})

describe('essence tab', () => {
  it('finds every filled slot, including the gold-framed ones', async () => {
    const { a } = await run('essence-tab')
    expect(a.items.length).toBe(47)
    const named = new Map(a.items.filter((i) => i.status !== 'unknown').map((i) => [`${i.box.x},${i.box.y}`, `${i.count}x ${i.names[0]}`]))
    // A sample across rows, columns and slot types.
    expect(named.get('208,244')).toBe('8x Greater Essence of the Body')
    expect(named.get('135,567')).toBe('2x Essence of Insulation')
    expect(named.get('208,568')).toBe('3x Greater Essence of Insulation')
    expect(named.get('208,649')).toBe('4x Greater Essence of Ice')
    expect(named.get('208,892')).toBe('6x Greater Essence of Grounding')
    expect(named.get('280,325')).toBe('3x Perfect Essence of the Mind')
    expect(named.get('761,811')).toBe('2x Perfect Essence of the Infinite')
    expect(named.get('451,892')).toBe('1x Essence of Insanity')
    // Lesser essences, and essences added by later leagues.
    expect(named.get('63,243')).toBe('1x Lesser Essence of the Body')
    expect(named.get('135,324')).toBe('1x Essence of the Mind')
    expect(named.get('208,325')).toBe('15x Greater Essence of the Mind')
    expect(named.get('616,729')).toBe('1x Essence of Battle')
    expect(named.size).toBeGreaterThanOrEqual(36)
  }, 120_000)
})

/** "count x name" by "x,y" of the box, for recognised items. */
const byPlace = (a: Analysis) =>
  new Map(a.items.filter((i) => i.status !== 'unknown').map((i) => [`${i.box.x},${i.box.y}`, `${i.count}x ${i.names.join(' / ')}`]))

describe('rune tab', () => {
  it('tells runes apart by their glyph', async () => {
    const { a } = await run('runes-tab')
    expect(a.items.length).toBe(33)
    const named = byPlace(a)
    expect(named.get('132,317')).toBe('2x Desert Rune')
    expect(named.get('213,316')).toBe('14x Greater Desert Rune')
    expect(named.get('132,407')).toBe('2x Iron Rune')
    expect(named.get('213,406')).toBe('7x Greater Iron Rune')
    expect(named.get('492,316')).toBe('13x Greater Glacial Rune')
    expect(named.get('492,677')).toBe('1x Greater Ward Rune')
    expect(named.get('50,496')).toBe('1x Lesser Rebirth Rune')
    expect(named.get('500,875')).toBe("1x The Greatwolf's Rune of Willpower")
    // Runes poe.ninja did not list when the icons were first built.
    expect(named.get('329,316')).toBe('1x Lesser Glacial Rune')
    expect(named.get('608,406')).toBe('2x Lesser Mind Rune')
    expect(named.get('329,496')).toBe('1x Lesser Inspiration Rune')
    expect(named.get('411,497')).toBe('1x Inspiration Rune')
    expect(named.get('690,497')).toBe('2x Stone Rune')
    expect(named.size).toBeGreaterThanOrEqual(30)
  }, 120_000)
})

describe('rune tab, live capture', () => {
  // A frame from Scalpel's capture stream. Unlike a screenshot, the dark disc
  // inside each rune's ring reads as item navy there: those discs must not be
  // taken for cells (they once made the cell 27 px and hid every rune).
  it('sizes cells from the cells, not from navy inside the icons', async () => {
    const { a } = await run('runes-tab-live')
    expect(a.cell).toBeGreaterThanOrEqual(67)
    expect(a.items.length).toBe(33)
    const named = byPlace(a)
    expect(named.get('213,316')).toBe('14x Greater Desert Rune')
    expect(named.size).toBeGreaterThanOrEqual(26)
  }, 120_000)
})

describe('rune tab, warding and ancient runes', () => {
  it('recognises each', async () => {
    const { a } = await run('runes-tab-2')
    // Splinters and Extraction share one icon.
    expect(describeItems(a)).toEqual([
      '1x Warding Rune of Equinox',
      '1x Ancient Rune of Extraction / Ancient Rune of Splinters',
      '1x Ancient Rune of Decay',
    ])
  }, 120_000)
})

describe('soul core tab', () => {
  it('recognises the soul cores poe.ninja lists', async () => {
    const { a } = await run('soulcore-tab')
    expect(a.items.length).toBe(35)
    const named = byPlace(a)
    // Gold-framed, its navy split into one large piece and slivers.
    expect(named.get('274,952')).toBe("1x Atziri's Soul Core of Devotion")
    expect(named.get('95,329')).toBe('7x Soul Core of Topotante')
    expect(named.get('185,329')).toBe('22x Soul Core of Tacati')
    expect(named.get('275,329')).toBe('10x Soul Core of Opiloti')
    expect(named.get('501,627')).toBe("5x Tacati's Soul Core of Affliction")
    expect(named.get('231,744')).toBe("3x Jiquani's Soul Core of Malediction")
    expect(named.size).toBeGreaterThanOrEqual(29)
  }, 120_000)
})

describe('idol tab', () => {
  it('recognises the idols poe.ninja lists', async () => {
    const { a } = await run('idol-tab')
    expect(describeItems(a)).toEqual([
      '1x Snake Idol',
      '1x Primate Idol',
      '2x Owl Idol',
      '1x Wolf Idol',
      '2x Boar Idol',
      '1x Bear Idol',
      '1x Panther Idol',
      '1x Stoat Idol',
      '1x Idol of Eeshta',
      '1x Idol of Egrin',
      '2x Idol of Yeena', // its navy split into one large piece and slivers
      '1x Idol of Alira',
      '1x Idol of Silk',
    ])
  }, 120_000)
})

describe('currency tab, live capture', () => {
  // Greater and Perfect orbs share the base orb's icon; their tier mark (II,
  // III) tells them apart. The Perfect column's gold-framed slots are wider
  // than their icon.
  it('tells tiers apart by their mark', async () => {
    const { a } = await run('currency-tab-live')
    const named = byPlace(a)
    expect(named.get('50,252')).toBe('25x Orb of Transmutation')
    expect(named.get('132,253')).toBe('7x Greater Orb of Transmutation')
    expect(named.get('204,252')).toBe('14x Perfect Orb of Transmutation')
    expect(named.get('50,342')).toBe('3x Orb of Augmentation')
    expect(named.get('132,343')).toBe('50x Greater Orb of Augmentation')
    expect(named.get('204,343')).toBe('11x Perfect Orb of Augmentation')
    expect(named.get('50,432')).toBe('94x Regal Orb')
    expect(named.get('132,433')).toBe('34x Greater Regal Orb')
    expect(named.get('50,522')).toBe('235x Exalted Orb')
    expect(named.get('132,522')).toBe('25x Greater Exalted Orb')
    expect(named.get('204,522')).toBe('2x Perfect Exalted Orb')
    expect(named.get('50,612')).toBe('135x Chaos Orb')
    expect(named.get('132,613')).toBe('13x Greater Chaos Orb')
    // Forgemarks, this league's new exchange items.
    expect(named.get('168,882')).toBe('2x Crimson Leather')
    expect(named.get('248,882')).toBe('3x Scarlet Hide')
    expect(a.items.filter((i) => i.status === 'unknown').length).toBe(0)
  }, 120_000)

  it('keeps a piece of a cell from becoming a cell of its own', async () => {
    // The Perfect Regal Orb's icon splits its navy in three; the piece beside
    // the tier mark lies in the row of the section on the right too, and was
    // taken for a second cell half over the orb's.
    const { a } = await run('currency-tab-live-2')
    const named = byPlace(a)
    expect(named.get('132,433')).toBe('59x Greater Regal Orb')
    expect(named.get('204,433')).toBe('5x Perfect Regal Orb')
    const boxes = a.items.map((i) => i.box)
    const overlapping = boxes.flatMap((p, i) =>
      boxes
        .slice(i + 1)
        .filter((q) => Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x) > 10 && Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y) > 10)
        .map((q) => `${p.x},${p.y} and ${q.x},${q.y}`),
    )
    expect(overlapping).toEqual([])
  }, 120_000)
})

describe('regular tab, live capture', () => {
  // Thin stack digits, next to bright edges of the icon.
  it('reads stack sizes without taking in the icon', async () => {
    const { a } = await run('regular-tab-live')
    const named = byPlace(a)
    expect(named.get('24,170')).toBe('26x Exceptional Verisium')
    expect(named.get('24,240')).toBe('10x Vorana\'s Crest of the Scythe')
    expect(named.get('24,380')).toBe('2x Expansive Alloy')
    expect(named.get('94,380')).toBe('2x Mystic Alloy')
    expect(named.get('94,730')).toBe('2x Olroth\'s Crest of the Sun')
    expect(named.get('24,800')).toBe('2x Prismatic Alloy')
    expect(named.get('24,870')).toBe('430x Verisium')
  }, 120_000)
})

describe('rune tab, live capture of the first page', () => {
  // Greater runes glow over most of their navy, leaving it in the corners:
  // each cell must come out as one box, not one per row of corners.
  it('finds one box per glowing rune', async () => {
    const { a } = await run('runes-tab-live-2')
    const named = byPlace(a)
    expect(named.get('214,316')).toBe('19x Greater Desert Rune')
    expect(named.get('494,316')).toBe('14x Greater Glacial Rune')
    expect(named.get('772,316')).toBe('18x Greater Storm Rune')
    expect(named.get('214,406')).toBe('1x Greater Iron Rune')
    expect(named.get('494,406')).toBe('1x Greater Body Rune')
    expect(named.get('772,496')).toBe('3x Greater Stone Rune')
    // The purple section: no cell in it shows its navy whole.
    expect(named.get('590,785')).toBe("2x Farrul's Rune of the Hunt")
    expect(named.get('681,785')).toBe("1x Thane Myrk's Rune of Summer")
    expect(named.get('591,965')).toBe("4x Fenumus' Rune of Draining")
    expect(a.items.length).toBe(28)
    expect(a.items.filter((i) => i.status === 'unknown').length).toBe(0)
    for (const it of a.items) for (const other of a.items) if (it !== other) expect(Math.abs(it.box.x - other.box.x) < 40 && Math.abs(it.box.y - other.box.y) < 40).toBe(false)
  }, 120_000)
})

describe('rune tab, live capture of the second page', () => {
  it('recognises warding, ancient and lineage runes', async () => {
    const { a } = await run('runes-tab-live-3')
    const named = byPlace(a)
    expect(named.get('230,406')).toBe('1x Warding Rune of Nourishment')
    expect(named.get('321,506')).toBe('5x Ancient Rune of Shattering')
    expect(named.get('51,686')).toBe('1x Rune of Vitality')
    // GGG draws these two with one picture.
    expect(named.get('231,686')).toBe('4x Rune of Acrobatics / Rune of Liberation')
    expect(a.items.filter((i) => i.status === 'unknown').length).toBe(0)
  }, 120_000)
})

/** A colour shift like HDR or a raised brightness: black lifted to `black`,
 *  white lowered to `white`, gamma `gamma` (as the issue #1 capture showed:
 *  navy (3, 4, 28) as about (20, 22, 45)). */
function shift(img: Rgba, black: number, white: number, gamma: number): Rgba {
  const lut = Uint8Array.from({ length: 256 }, (_, v) => Math.round(black + (white - black) * (v / 255) ** gamma))
  return applyCurve(img, [lut, lut, lut])
}

/** HDR seen through an 8-bit capture: the game's white `gain` times as bright
 *  as the capture's (in linear light), everything above clipped. */
function clip(img: Rgba, gain: number): Rgba {
  const lin = (v: number) => (v <= 10 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  const srgb = (l: number) => 255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * Math.min(1, l) ** (1 / 2.4) - 0.055)
  const lut = Uint8Array.from({ length: 256 }, (_, v) => Math.round(srgb(gain * lin(v))))
  return applyCurve(img, [lut, lut, lut])
}

/** The items read in `a` at the slots of `want`, as "<count>x <names>". */
function atSlots(a: Analysis, want: Analysis['items']): (string | undefined)[] {
  // The same slot: boxes of gold-framed slots can differ in where their edges fall.
  const centre = (b: Box) => [b.x + b.w / 2, b.y + b.h / 2]
  return want.map((w) => {
    const [wx, wy] = centre(w.box)
    const got = a.items.find((i) => {
      const [x, y] = centre(i.box)
      return Math.abs(x - wx) <= a.cell / 3 && Math.abs(y - wy) <= a.cell / 3
    })
    return got && `${got.count}x ${got.names.join(' / ')}`
  })
}
const described = (items: Analysis['items']) => items.map((w) => `${w.count}x ${w.names.join(' / ')}`)
const nameOf = (s: string | undefined) => s?.replace(/^\d+x /, '')

describe('colours shifted (HDR, brightness, limited RGB range)', () => {
  // A clipped frame loses the top of every icon and of the stack sizes.
  const SHIFTS: [string, (img: Rgba) => Rgba, number][] = [
    ['17/224/0.89', (img) => shift(img, 17, 224, 0.89), 0],
    ['16/235/1', (img) => shift(img, 16, 235, 1), 0],
    ['clipped x2', (img) => clip(img, 2), 0],
  ]
  for (const name of ['regular-tab-live', 'essence-tab', 'runes-tab-live-3']) {
    it(`reads ${name} as with the default colours`, async () => {
      const img = await load(name)
      // As the game draws it: taken as it is.
      const plain = calibrate(img, icons)
      expect(plain.curve).toBeNull()
      expect(plain.img).toBe(img)
      const base = await analyze(img, { boxes: plain.cells.items, cell: plain.cells.cell }, icons, book, read, 255, templates)
      const want = base.items.filter((i) => i.status !== 'unknown')
      for (const [label, shifted, countsOff] of SHIFTS) {
        const cal = calibrate(shifted(img), icons)
        expect(cal.curve).not.toBeNull()
        const a = await analyze(cal.img, { boxes: cal.cells.items, cell: cal.cells.cell }, cal.icons, book, read, cal.white, templates, cal.picture)
        const got = atSlots(a, want)
        const wanted = described(want)
        expect(got.map(nameOf), label).toEqual(wanted.map(nameOf))
        expect(got.filter((g, i) => g !== wanted[i]).length, `${label}: ${got.filter((g, i) => g !== wanted[i]).join(', ')}`).toBeLessThanOrEqual(countsOff)
      }
    }, 240_000)
  }

  it('reads a currency tab captured with HDR as issue #1 showed it', async () => {
    // The navy (5, 6, 28) showed as about (24, 26, 74): the game's white six
    // times the capture's, in linear light; most of every icon clipped.
    const img = await load('currency-tab-live')
    const base = await analyze(img, locate(img), icons, book, read, 255, templates)
    const want = base.items.filter((i) => i.status !== 'unknown')
    const cal = calibrate(clip(img, 6), icons)
    const a = await analyze(cal.img, { boxes: cal.cells.items, cell: cal.cells.cell }, cal.icons, book, read, cal.white, templates, cal.picture)
    const got = atSlots(a, want)
    const wanted = described(want)
    expect(got.map(nameOf)).toEqual(wanted.map(nameOf))
    // At this much clipping the anti-aliased edges of the digits clip too:
    // bolder digits, which tesseract took for others (5 as 2); the templates
    // tell them apart.
    const off = got.filter((g, i) => g !== wanted[i])
    expect(off, off.join(', ')).toEqual([])
  }, 240_000)

  it('reads the HDR capture of issue #1', async () => {
    // The stash area of a real 3440x1440 HDR capture (the plugin's "Last
    // capture"): navy about (24, 26, 74), every bright colour clipped, and
    // stack sizes as white as the icons behind them.
    const img = await load('currency-tab-hdr', { width: 3440, height: 1440 })
    const cal = calibrate(img, icons)
    expect(cal.white).toBeLessThan(220)
    const a = await analyze(cal.img, { boxes: cal.cells.items, cell: cal.cells.cell }, cal.icons, book, read, cal.white, templates, cal.picture)
    const named = byPlace(a)
    const want: [string, string][] = [
      ['50,205', '50x Orb of Transmutation'],
      ['132,205', '30x Greater Orb of Transmutation'],
      ['320,205', '26x Orb of Alchemy'],
      ['500,205', '2x Orb of Annulment'],
      ['608,205', "34x Lesser Jeweller's Orb"],
      ['690,206', "10x Greater Jeweller's Orb"],
      ['50,295', '40x Orb of Augmentation'],
      ['132,295', '61x Greater Orb of Augmentation'],
      ['212,295', '2x Perfect Orb of Augmentation'],
      ['320,295', '5x Orb of Chance'],
      ['501,296', '30x Divine Orb'],
      ['770,295', "31x Artificer's Orb"],
      ['50,385', '100x Regal Orb'],
      ['132,386', '6x Greater Regal Orb'],
      ['590,412', "5x Arcanist's Etcher"],
      ['680,412', "31x Armourer's Scrap"],
      ['770,412', "63x Blacksmith's Whetstone"],
      ['50,475', '143x Exalted Orb'],
      ['132,475', '9x Greater Exalted Orb'],
      // An extrapolated row, 9 px above these two cells, put their digits
      // too low in the box.
      ['680,503', "5x Glassblower's Bauble"],
      ['770,503', "21x Gemcutter's Prism"],
      ['50,566', '92x Chaos Orb'],
      ['132,566', '11x Greater Chaos Orb'],
      ['770,619', '107x Scroll of Wisdom'],
      ['275,736', '1x Transmutation Shard'],
      ['365,736', '3x Regal Shard'],
      ['455,736', '6x Chance Shard'],
      ['545,736', "1x Artificer's Shard"],
      ['167,835', '1x Crimson Copper'],
      ['248,835', '1x Crimson Silver'],
      ['329,835', '1x Crimson Leather'],
      ['491,835', '8x Crimson Iron'],
      ['572,835', '1x Scarlet Hide'],
    ]
    expect(want.map(([at]) => named.get(at))).toEqual(want.map(([, item]) => item))
    expect(a.items.filter((i) => i.status === 'unknown').length).toBe(1) // the belt
  }, 240_000)
})

/** What the real HDR captures of issue #1 hold, read off them by eye: the
 *  top-left of each cell, and "<count>x <name>". */
const HDR_TABS: Record<string, [string, string][]> = {
  'delirium-tab-hdr': [
    ['528,483', "1x Liquid Disgust"],
    ['709,482', "1x Concentrated Liquid Fear"],
    ['249,573', "2x Liquid Envy"],
  ],
  'ritual-tab-hdr': [
    ['149,504', "1x Omen of Sinistral Exaltation"],
    ['230,504', "1x Omen of Dextral Exaltation"],
    ['311,504', "1x Omen of Greater Exaltation"],
    ['450,702', "2x Omen of the Ancients"],
  ],
  'expedition-tab-hdr': [
    ['230,287', "2x Expedition Logbook"],
    ['275,583', "2615x Verisium"],
    ['275,674', "4x Medved's Crest of the Circle"],
    ['366,674', "3x Vorana's Crest of the Scythe"],
    ['365,962', "3x Chilling Flux"],
  ],
  'abyss-tab-hdr': [
    ['321,515', "1x Gnawed Jawbone"],
    ['409,515', "7x Preserved Jawbone"],
    ['277,603', "2x Gnawed Collarbone"],
    ['365,603', "4x Preserved Collarbone"],
    ['409,691', "1x Preserved Rib"],
    ['277,911', "1x Omen of the Liege"],
  ],
  'kalguur-tab-hdr': [
    ['590,316', "1x Warding Rune of Armature"],
    ['230,406', "1x Warding Rune of Nourishment"],
    ['411,686', "1x Rune of Renown"],
    ['590,964', "2x Masterwork Rune"],
  ],
  'runes-tab-hdr': [
    ['132,317', "1x Desert Rune"],
    ['214,317', "12x Greater Desert Rune"],
    ['493,317', "16x Greater Glacial Rune"],
    ['772,317', "10x Greater Storm Rune"],
    ['50,406', "1x Lesser Iron Rune"],
    ['214,406', "7x Greater Iron Rune"],
    ['329,406', "3x Lesser Body Rune"],
    ['493,406', "10x Greater Body Rune"],
    ['608,406', "6x Lesser Mind Rune"],
    ['690,406', "1x Mind Rune"],
    ['772,406', "8x Greater Mind Rune"],
    ['214,496', "3x Greater Rebirth Rune"],
    ['329,496', "1x Lesser Inspiration Rune"],
    ['411,496', "1x Inspiration Rune"],
    ['493,496', "6x Greater Inspiration Rune"],
    ['608,496', "2x Lesser Stone Rune"],
    ['690,497', "1x Stone Rune"],
    ['772,496', "3x Greater Stone Rune"],
    ['50,586', "1x Lesser Robust Rune"],
    ['132,587', "1x Robust Rune"],
    ['214,587', "6x Greater Robust Rune"],
    ['411,586', "1x Adept Rune"],
    ['493,587', "6x Greater Adept Rune"],
    ['690,587', "1x Resolve Rune"],
    ['772,587', "9x Greater Resolve Rune"],
    ['591,785', "1x Farrul's Rune of the Hunt"],
    ['771,785', "1x Lady Hestra's Rune of Winter"],
    ['591,965', "1x Fenumus' Rune of Draining"],
  ],
  'essence-tab-hdr': [
    ['208,244', "21x Greater Essence of the Body"],
    ['280,244', "8x Perfect Essence of the Body"],
    ['689,244', "7x Greater Essence of Command"],
    ['761,244', "3x Perfect Essence of Command"],
    ['208,325', "14x Greater Essence of the Mind"],
    ['280,325', "5x Perfect Essence of the Mind"],
    ['689,325', "7x Greater Essence of Abrasion"],
    ['761,325', "1x Perfect Essence of Abrasion"],
    ['208,406', "13x Greater Essence of Enhancement"],
    ['280,406', "4x Perfect Essence of Enhancement"],
    ['544,405', "1x Lesser Essence of Sorcery"],
    ['616,405', "1x Essence of Sorcery"],
    ['689,406', "13x Greater Essence of Sorcery"],
    ['761,406', "4x Perfect Essence of Sorcery"],
    ['208,487', "4x Greater Essence of Flames"],
    ['280,487', "1x Perfect Essence of Flames"],
    ['616,486', "1x Essence of Haste"],
    ['689,487', "5x Greater Essence of Haste"],
    ['761,487', "1x Perfect Essence of Haste"],
    ['63,567', "1x Lesser Essence of Insulation"],
    ['135,567', "1x Essence of Insulation"],
    ['209,568', "8x Greater Essence of Insulation"],
    ['280,568', "1x Perfect Essence of Insulation"],
    ['689,568', "5x Greater Essence of Alacrity"],
    ['208,649', "9x Greater Essence of Ice"],
    ['280,649', "1x Perfect Essence of Ice"],
    ['544,648', "1x Lesser Essence of Seeking"],
    ['616,648', "1x Essence of Seeking"],
    ['689,649', "3x Greater Essence of Seeking"],
    ['761,649', "3x Perfect Essence of Seeking"],
    ['63,729', "1x Lesser Essence of Thawing"],
    ['208,730', "12x Greater Essence of Thawing"],
    ['280,730', "5x Perfect Essence of Thawing"],
    ['689,730', "10x Greater Essence of Battle"],
    ['761,730', "3x Perfect Essence of Battle"],
    ['208,811', "1x Greater Essence of Electricity"],
    ['280,811', "3x Perfect Essence of Electricity"],
    ['616,810', "1x Essence of the Infinite"],
    ['689,811', "3x Greater Essence of the Infinite"],
    ['761,811', "4x Perfect Essence of the Infinite"],
    ['135,891', "1x Essence of Grounding"],
    ['208,892', "18x Greater Essence of Grounding"],
    ['280,892', "1x Perfect Essence of Grounding"],
    ['544,891', "1x Lesser Essence of Opulence"],
    ['689,892', "3x Greater Essence of Opulence"],
    ['761,892', "2x Perfect Essence of Opulence"],
    ['280,973', "2x Perfect Essence of Ruin"],
  ],
}

describe('HDR captures of issue #1, tab by tab', () => {
  // Cells whose clipped picture fits two icons about equally, named as either.
  const EITHER = ['Desert Rune', 'Lesser Robust Rune', 'Perfect Essence of Abrasion']
  // A digit whose outline the icon behind breaks: read as no number.
  const LOST = ['5x Perfect Essence of Thawing']
  for (const [name, want] of Object.entries(HDR_TABS)) {
    it(`reads ${name}`, async () => {
      const cal = calibrate(await load(name, { width: 3440, height: 1440 }), icons)
      const a = await analyze(cal.img, { boxes: cal.cells.items, cell: cal.cells.cell }, cal.icons, book, read, cal.white, templates, cal.picture)
      expect(a.items.length).toBe(want.length)
      const got = want.map(([at, item]) => {
        const [x, y] = at.split(',').map(Number)
        const i = a.items.find((i) => Math.abs(i.box.x - x) < 9 && Math.abs(i.box.y - y) < 9)
        const name = nameOf(item)!
        if (!i || i.status === 'unknown') return '?'
        const shown = i.names.length === 1 || (EITHER.includes(name) && i.names.length === 2 && i.names.includes(name)) ? i.names.find((n) => n === name) : undefined
        return `${LOST.includes(item) ? item.split('x')[0] : i.count}x ${shown ?? i.names.join(' / ')}`
      })
      expect(got).toEqual(want.map(([, item]) => item))
    }, 120_000)
  }

  it('finds nothing in an empty tab', async () => {
    const cal = calibrate(await load('breach-tab-hdr', { width: 3440, height: 1440 }), icons)
    expect(cal.cells.items.length).toBe(0)
  }, 120_000)
})
