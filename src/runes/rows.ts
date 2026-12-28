/**
 * Finds the reward rows of the Runeshape Combinations list from pixel colours.
 *
 * Each reward is a light parchment plate (icons on the left, "6x Name" right
 * aligned) on the darker page of the book. The list sits at the left edge of
 * the game and scales with the window height (and the in-game UI scale), so
 * rows are found by colour, not by fixed positions.
 */

import { crop, resize, type Rgba } from '../core/image'
import { CLIPPED, linear, srgb } from '../core/tone'

export interface Row {
  /** Plate bounds in frame px; x1 / y1 exclusive. */
  x0: number
  y0: number
  x1: number
  y1: number
  /** Left edge of the reward text (the text is right aligned on the plate). */
  textX0: number
  /** The text line's top and bottom (exclusive). Taller rows carry their
   *  icons above the text, so the text is not centred on the plate. */
  textY0: number
  textY1: number
}

/** The list is read at most this tall; it needs no more. */
const MAX_HEIGHT = 1080

/** The part of a game frame the list can be in, scaled down to `MAX_HEIGHT`:
 *  its height stands for the frame's. */
export function listPart(img: Rgba): Rgba {
  const w = Math.min(img.width, img.height)
  const part = w < img.width ? crop(img, { x: 0, y: 0, w, h: img.height }) : img
  const k = MAX_HEIGHT / img.height
  return k < 1 ? resize(part, Math.round(w * k), MAX_HEIGHT) : part
}

/** Plates are a light beige; the page around them is the same hue, darker. */
function isPlate(r: number, g: number, b: number): boolean {
  return r >= 150 && r >= g && g >= b - 4 && r - b >= 8 && r - b <= 70
}

/** How much redder than blue a plate is at most, where red is clipped and only
 *  blue tells a plate from the page around it. */
const TINT = 48

/** Text and icon outlines are dark brown or black. */
function isInk(r: number, g: number, b: number): boolean {
  return Math.max(r, g, b) < 95
}

const PLATE = 1
const INK = 2


/** What each pixel of `img` left of `xb` is: PLATE, INK or neither.
 *
 *  With HDR on, an 8-bit capture shows the game's colours `gain` times
 *  brighter in linear light, clipped at white: the plates go white and the
 *  page turns the beige the plates were. Each value is taken back to the
 *  colour the game drew, and a clipped one to every colour from its least
 *  up: a pixel is plate when some colour in that range is. A `gain` below 1
 *  does the same for a picture darker than usual. */
function classify(img: Rgba, xb: number, gain: number): Uint8Array {
  const lo = Uint8Array.from({ length: 256 }, (_, v) => Math.round(srgb(linear(v) / gain)))
  const { data, width, height } = img
  const out = new Uint8Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < xb; x++) {
      const i = y * width + x
      const r = data[i * 4]
      const g = data[i * 4 + 1]
      const b = data[i * 4 + 2]
      if (gain === 1) out[i] = isPlate(r, g, b) ? PLATE : isInk(r, g, b) ? INK : 0
      else if (isInk(lo[r], lo[g], lo[b])) out[i] = INK
      else {
        const hb = b < CLIPPED ? lo[b] : 255
        const hg = g < CLIPPED ? lo[g] : 255
        const hr = r < CLIPPED ? lo[r] : Math.min(255, hb + TINT)
        // isPlate, for some colour in the ranges.
        if (hr >= 150 && hr >= lo[g] && hg >= lo[b] - 4 && hr - lo[b] >= 8 && lo[r] - hb <= 70) out[i] = PLATE
      }
    }
  }
  return out
}

/** A frame with each pixel's kind (classify). */
interface Seen {
  img: Rgba
  kind: Uint8Array
}

const is = (s: Seen, x: number, y: number, k: number) => s.kind[y * s.img.width + x] === k

/** The longest run of plate pixels on row `y` within [xa, xb), allowing small
 *  breaks (letters and icon frames cut a plate into pieces). */
function longestRun(s: Seen, y: number, xa: number, xb: number, gap: number): [number, number] {
  let best: [number, number] = [0, 0]
  let start = -1
  let last = -1
  for (let x = xa; x < xb; x++) {
    if (is(s, x, y, PLATE)) {
      if (start < 0 || x - last > gap) start = x
      last = x
      if (last + 1 - start > best[1] - best[0]) best = [start, last + 1]
    }
  }
  return best
}

const median = (xs: number[]) => {
  const s = xs.slice().sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

/** Image rows that hold one plate, with each row's plate run. */
interface Band {
  y0: number
  y1: number
  runs: [number, number][]
}

const bandX0 = (b: Band) => median(b.runs.map((r) => r[0]))
const bandX1 = (b: Band) => median(b.runs.map((r) => r[1]))

/** Tone gains tried (classify), the first winning a tie: the colours as they
 *  are, then a darker picture (some players' plates are barely light enough to
 *  pass for plates), then a brighter one (HDR on). */
const GAINS = [1, 0.85, 0.7, 0.55, 1.25, 1.5, 1.75, 2, 2.5, 3, 3.5, 4]
/** Those tried too where part of the picture is clipped to white, as only such
 *  a gain leaves the plates. */
const WHITE_GAINS = [5, 6, 7, 8.5, 10]
const WHITE_SHARE = 0.02

function gainsFor(img: Rgba): number[] {
  let white = 0
  let n = 0
  for (let o = 0; o < img.data.length; o += 4 * 7) {
    n++
    if (img.data[o] >= CLIPPED && img.data[o + 1] >= CLIPPED) white++
  }
  return white >= WHITE_SHARE * n ? [...GAINS, ...WHITE_GAINS] : GAINS
}

/** From this gain up the page is as white as the plates, and only the dark
 *  line around a plate, a few px wide, ends it. */
const WASHED = 7

/** Gains within this factor of the best one may fill in rows it missed. */
const NEAR_GAIN = 1.35

export interface List {
  rows: Row[]
  gain: number
}

/** The reward rows, top to bottom, and the tone gain they were found at (1
 *  for the usual colours, less for a darker picture, more with HDR on): the
 *  gain that finds the most rows, and all of each, with the rows it missed
 *  filled in from the gains near it. No rows when the list is not on screen. */
export function findList(img: Rgba): List {
  let best = { rows: [] as Row[], gain: 1 }
  let bestN = 0
  let bestH = 0
  const found = gainsFor(img).map((gain) => ({ gain, rows: findRows(img, gain) }))
  for (const { gain, rows } of found) {
    const n = rows.filter(hasTextLine).length
    const h = rows.reduce((sum, r) => sum + r.y1 - r.y0, 0)
    // The same rows but clearly taller: the gain before saw only part of the
    // plates, which can cut their text. Other rows can be taller for being two
    // run together.
    const same = rows.length === best.rows.length && rows.every((r, i) => r.y0 < best.rows[i].y1 && best.rows[i].y0 < r.y1)
    if (n > bestN || (n === bestN && (same || !best.rows.length) && h > bestH * 1.15)) {
      best = { rows, gain }
      bestN = n
      bestH = h
    }
  }
  const near = found.filter((f) => f.gain !== best.gain && Math.max(f.gain / best.gain, best.gain / f.gain) <= NEAR_GAIN)
  return { rows: near.reduce((rows, f) => fillIn(rows, f.rows, img.height), best.rows), gain: best.gain }
}

/** Whether the row's text was told apart from its plate. At a gain too far off,
 *  the plate runs on into the page beside it, and the dark edge between them
 *  passes for text as tall as the plate. */
const hasTextLine = (r: Row) => r.textY1 - r.textY0 < (r.y1 - r.y0) * 0.8

/** `rows` with what `others`, the same list at another gain, has more of. The
 *  plates of one frame are not equally bright (the list fades out at its
 *  bottom, the row under the mouse glows), so no single gain is right for all:
 *  a row can be missing at one, or run together with the next. */
function fillIn(rows: Row[], others: Row[], H: number): Row[] {
  if (!rows.length) return rows
  const edge = median(rows.map((r) => r.x1))
  // A row scrolled halfway out of the list shows only part of its text, or
  // none that stands apart from the plate: it is no reward to read.
  const textH = median(rows.map((r) => r.textY1 - r.textY0))
  const whole = (o: Row) => o.textY1 - o.textY0 >= textH * 0.7 && o.textY1 - o.textY0 <= textH * 1.5
  const same = others.filter((o) => Math.abs(o.x1 - edge) <= H * 0.012 && whole(o))
  const slack = H * 0.005
  // Two rows of the other gain inside one of ours: ours is both in one.
  const kept = rows.filter((r) => same.filter((o) => o.y0 >= r.y0 - slack && o.y1 <= r.y1 + slack).length < 2)
  // Above the first row, a plate of another height is one cut by the list's top.
  const cut = (o: Row) =>
    kept.length > 0 &&
    kept.every((r) => o.y0 < r.y0 && Math.abs(o.y1 - o.y0 - (r.y1 - r.y0)) > (r.y1 - r.y0) * 0.15)
  const more = same.filter((o) => kept.every((r) => o.y1 <= r.y0 || o.y0 >= r.y1) && !cut(o))
  return [...kept, ...more].sort((a, b) => a.y0 - b.y0)
}

/** The reward rows, top to bottom, with the tone gain `gain` (classify).
 *  Empty when the list is not on screen. */
export function findRows(img: Rgba, gain = 1): Row[] {
  const H = img.height
  const xb = Math.min(img.width, Math.round(H * 1.0))
  const seen: Seen = { img, kind: classify(img, xb, gain) }
  const minRun = Math.round(H * 0.25)
  const gap = Math.max(2, Math.round(H * (gain >= WASHED ? 0.002 : 0.006)))

  // Plate lines: image rows with a long plate run.
  const runs: ([number, number] | null)[] = []
  for (let y = 0; y < H; y++) {
    const r = longestRun(seen, y, 0, xb, gap)
    runs.push(r[1] - r[0] >= minRun ? r : null)
  }

  // Text and icons across a plate leave shorter runs on its lines; the dark
  // page between plates leaves almost none. Only the plate's own span counts:
  // the game world right of the list can be the colour of a plate.
  const weakRun = Math.round(H * 0.05)
  const crossesPlate = (y: number, b: Band) => {
    const [xa, xz] = b.runs[b.runs.length - 1]
    const r = longestRun(seen, y, xa, xz, gap)
    return r[1] - r[0] >= weakRun
  }

  // Bands of consecutive plate lines. Lines through a plate's text or icons
  // neither end a band nor extend it: on a short row they can cut the plate
  // lines for longer than `gap`. Only lines with next to no plate count as a
  // break, and few of them do: the glow round the row under the mouse covers
  // part of the dark page between it and its neighbours.
  const maxMiss = Math.max(2, Math.round(H * 0.0035))
  const bands: Band[] = []
  let cur: Band | null = null
  let miss = 0
  for (let y = 0; y < H; y++) {
    const r = runs[y]
    if (r) {
      if (cur && miss <= maxMiss) {
        cur.y1 = y + 1
        cur.runs.push(r)
      } else {
        cur = { y0: y, y1: y + 1, runs: [r] }
        bands.push(cur)
      }
      miss = 0
    } else if (!cur || !crossesPlate(y, cur)) miss++
  }

  const minH = H * 0.025
  const maxH = H * 0.1

  // Ornaments on a tall plate can break its plate lines between the icons and
  // the text, splitting it in two bands: a band with no text at its right edge
  // joins the band just below it.
  const joinY = Math.round(H * 0.02)
  const joined: Band[] = []
  for (const b of bands) {
    const prev = joined[joined.length - 1]
    if (
      prev &&
      b.y0 - prev.y1 <= joinY &&
      b.y1 - prev.y0 <= maxH &&
      prev.y1 - prev.y0 >= minH &&
      Math.abs(bandX1(prev) - bandX1(b)) <= gap * 2 &&
      textStart(seen, bandX0(prev), prev.y0, bandX1(prev), prev.y1) === null
    ) {
      prev.y1 = b.y1
      prev.runs.push(...b.runs)
    } else joined.push(b)
  }

  const rows: Row[] = []
  for (const b of joined) {
    const h = b.y1 - b.y0
    if (h < minH || h > maxH) continue
    const x0 = bandX0(b)
    const x1 = bandX1(b)
    // Every reward has its text at the right: a band without is no reward.
    const textX0 = textStart(seen, x0, b.y0, x1, b.y1)
    if (textX0 === null) continue
    const [textY0, textY1] = textLine(seen, textX0, x1, b.y0, b.y1)
    rows.push({ x0, y0: b.y0, x1, y1: b.y1, textX0, textY0, textY1 })
  }

  // Rows of one list share their right edge (icons hide part of the left
  // edge): keep the largest group.
  const groups: Row[][] = []
  for (const r of rows) {
    const g = groups.find((g) => Math.abs(g[0].x1 - r.x1) <= gap * 2)
    if (g) g.push(r)
    else groups.push([r])
  }
  return groups.sort((a, b) => b.length - a.length)[0] ?? []
}

/** The text's left edge: the rightmost cluster of ink columns, where clusters
 *  are split by a stretch of plain plate wider than a word space. Icons on the
 *  left sit well apart from the text. Null when no ink reaches the plate's
 *  right side (the text is right aligned): an icon strip. */
function textStart(s: Seen, x0: number, y0: number, x1: number, y1: number): number | null {
  const H = s.img.height
  // Skip the plate's frame at the top and bottom.
  const ya = y0 + Math.round((y1 - y0) * 0.15)
  const yb = y1 - Math.round((y1 - y0) * 0.15)
  const ink: boolean[] = []
  for (let x = x0; x < x1; x++) {
    let n = 0
    for (let y = ya; y < yb; y++) if (is(s, x, y, INK)) n++
    ink.push(n > 0)
  }
  const split = Math.round(H * 0.022)
  // Ignore the plate's right frame.
  let x = ink.length - 1 - Math.round(H * 0.006)
  while (x >= 0 && !ink[x]) x--
  if (x < ink.length - Math.round(H * 0.03)) return null
  let left = x
  let blank = 0
  for (; x >= 0; x--) {
    if (ink[x]) {
      left = x
      blank = 0
    } else if (++blank > split) break
  }
  return x0 + left
}

/** The text line's vertical extent: the lowest run of image rows with ink
 *  between `textX0` and the plate's right frame, allowing the small gaps of
 *  i-dots and apostrophes. Falls back to the whole plate. */
function textLine(s: Seen, textX0: number, x1: number, y0: number, y1: number): [number, number] {
  const H = s.img.height
  const xb = x1 - Math.round(H * 0.006)
  const join = Math.max(2, Math.round(H * 0.005))
  const minH = Math.round(H * 0.008)
  const ink: boolean[] = []
  for (let y = y0 + 2; y < y1 - 2; y++) {
    let hit = false
    for (let x = textX0; x < xb && !hit; x++) hit = is(s, x, y, INK)
    ink.push(hit)
  }
  // Runs of ink rows, gaps up to `join` closed; keep the lowest tall-enough run.
  let best: [number, number] | null = null
  let start = -1
  let last = -2 * join
  const close = () => {
    if (start >= 0 && last + 1 - start >= minH) best = [y0 + 2 + start, y0 + 2 + last + 1]
  }
  ink.forEach((hit, i) => {
    if (!hit) return
    if (i - last > join + 1) {
      close()
      start = i
    }
    last = i
  })
  close()
  return best ?? [y0, y1]
}
