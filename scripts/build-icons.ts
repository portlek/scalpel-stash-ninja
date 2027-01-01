/**
 * Builds src/data/icons.json: a signature of every item on PoE2's currency
 * exchange and of every unique poe.ninja prices. Run with `npm run icons`
 * (Node 23.6+ runs this TypeScript directly). Re-run when a league adds items.
 *
 * The plugin cannot fetch these at runtime: neither poe.ninja, the trade site
 * nor the PoE CDN sends CORS headers, so a renderer cannot read them.
 *
 *   node scripts/build-icons.ts [league ...]
 *
 * Exchange items are those poe.ninja prices plus every one the trade site
 * offers: knowing an item poe.ninja does not price keeps it from being taken
 * for a lookalike that it does. Their icons are the trade site's (the PoE CDN,
 * the pictures the game draws), else poe.ninja's. Uniques come from poe.ninja,
 * once per base type, since that is how they are priced. Leagues default to
 * every softcore economy league poe.ninja lists. Items already in icons.json
 * are kept even when neither lists them any more (poe.ninja drops items nobody
 * traded lately).
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { type IconFile, isUnique, type ItemRef } from '../src/core/icons.ts'
import { coarse, distance, FINE, fromBase64, signature, toBase64 } from '../src/core/signature.ts'

const NINJA = 'https://poe.ninja/poe2/api'
/** The trade site's exchange items, with their PoE CDN icon paths. */
const STATIC = 'https://www.pathofexile.com/api/trade2/data/static'
/** The trade API refuses requests without a descriptive user agent. */
const USER_AGENT = 'scalpel-stash-ninja icon builder (+https://github.com/scalpelpoe/scalpel-stash-ninja)'
/** Trade site categories that are not exchange items worth matching. */
const STATIC_SKIP = new Set(['Waystones'])
const CDN = 'https://web.poecdn.com'
/** Icon pixels per cell on assets.poe.ninja: 104 per cell plus a 4 px margin. */
const CELL_PX = 104
const MARGIN_PX = 4
const EXCHANGE_TYPES = [
  'Currency',
  'Fragments',
  'Abyss',
  'UncutGems',
  'LineageSupportGems',
  'Essences',
  'SoulCores',
  'Idols',
  'Runes',
  'Verisium',
  'Ritual',
  'Expedition',
  'Delirium',
  'Breach',
  'Forgemarks',
]
const UNIQUE_TYPES = [
  'UniqueWeapons',
  'UniqueArmours',
  'UniqueAccessories',
  'UniqueFlasks',
  'UniqueCharms',
  'UniqueJewels',
  'UniqueTablets',
  'UniqueSanctumRelics',
]
/** Items the game draws unlike any picture poe.ninja or the trade site has,
 *  cut out of a capture of the game (scripts/pictures/). */
const PICTURES: { item: ItemRef; file: string; w: number; h: number }[] = [
  // poe.ninja shows the plain shield; the game one in flames.
  { item: { name: 'Rise of the Phoenix', base: 'Omen Crest Shield' }, file: 'rise-of-the-phoenix.png', w: 2, h: 3 },
]
/** Icons closer than this are treated as the same picture. */
const SAME_ICON = 4
const BATCH = 16

interface Group {
  items: ItemRef[]
  w: number
  h: number
  sig: Uint8Array
}

async function json<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } })
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  return (await res.json()) as T
}

/** An icon's size in cells. A PoE CDN path holds it (the segment after
 *  "/gen/image/" is base64 JSON); else it follows from the pixel size. */
function cells(image: string, width: number, height: number): { w: number; h: number } {
  const coded = /\/gen\/image\/([^/]+)\//.exec(image)?.[1]
  if (coded) {
    try {
      const meta = JSON.parse(Buffer.from(coded, 'base64url').toString())[2]
      return { w: meta.w ?? 1, h: meta.h ?? 1 }
    } catch {
      // fall through to the pixel size
    }
  }
  return { w: Math.max(1, Math.round(width / CELL_PX)), h: Math.max(1, Math.round(height / CELL_PX)) }
}

/** The part of an icon that is drawn over its cells. assets.poe.ninja icons
 *  carry a margin; matched against stash screenshots, the icon lines up best
 *  with its cells 1 px in from the top-left, 3 px narrower. */
function drawn(width: number, height: number): [number, number, number, number] {
  const margin = (n: number) => n > CELL_PX && (n - MARGIN_PX) % CELL_PX === 0
  return margin(width) && margin(height) ? [1, 1, width - 3, height - 3] : [0, 0, width, height]
}

/** Transparent px to add at the left and top (and as many opposite) where a
 *  picture is of fewer cells than its item takes: the game centres it there. */
function padding(width: number, height: number, w: number, h: number): { x: number; y: number } {
  const wide = (height * w) / h
  const high = (width * h) / w
  if (wide > width * 1.15) return { x: Math.round((wide - width) / 2), y: 0 }
  if (high > height * 1.15) return { x: 0, y: Math.round((high - height) / 2) }
  return { x: 0, y: 0 }
}

async function leagues(): Promise<string[]> {
  const args = process.argv.slice(2)
  if (args.length) return args
  const state = await json<{ economyLeagues: { name: string; hardcore: boolean }[] }>(`${NINJA}/data/index-state`)
  return state.economyLeagues.filter((l) => !l.hardcore).map((l) => l.name)
}

const refKey = (i: ItemRef) => `${i.name}|${i.base ?? ''}`
const byName = (a: ItemRef, b: ItemRef) => refKey(a).localeCompare(refKey(b))

/** One group per line, so a diff shows which icons changed. */
function fileText({ leagues, builtAt, size, groups }: IconFile): string {
  const note = 'Generated by scripts/build-icons.ts from the PoE2 trade site and poe.ninja. Do not edit.'
  const head = Object.entries({ note, leagues, builtAt, size }).map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)},\n`)
  return `{\n${head.join('')} "groups": [\n${groups.map((g) => `  ${JSON.stringify(g)}`).join(',\n')}\n ]\n}\n`
}

async function main(): Promise<void> {
  const found = new Map<string, { item: ItemRef; image: string }>()
  const add = (item: ItemRef, image?: string) => {
    if (image && !found.has(refKey(item))) found.set(refKey(item), { item, image })
  }

  // The trade site first: its pictures are the ones the game draws.
  const trade = await json<{ result: { id: string; entries: { text: string; image?: string }[] }[] }>(STATIC)
  for (const cat of trade.result) if (!STATIC_SKIP.has(cat.id)) for (const e of cat.entries) add({ name: e.text }, e.image)
  const fromTrade = found.size

  const used = await leagues()
  let uniques = 0
  for (const league of used) {
    const query = (type: string) => `overview?league=${encodeURIComponent(league)}&type=${type}`
    for (const type of EXCHANGE_TYPES) {
      const body = await json<{ items?: { name: string; image?: string }[] }>(`${NINJA}/economy/exchange/current/${query(type)}`)
      for (const i of body.items ?? []) add({ name: i.name }, i.image)
    }
    for (const type of UNIQUE_TYPES) {
      const body = await json<{ lines?: { name: string; baseType: string; icon?: string }[] }>(`${NINJA}/economy/stash/current/item/${query(type)}`)
      const before = found.size
      for (const l of body.lines ?? []) add({ name: l.name, base: l.baseType }, l.icon)
      uniques += found.size - before
    }
    console.log(`${league}: ${found.size} items so far`)
  }
  console.log(`${fromTrade} items from the trade site, ${found.size - fromTrade} more from poe.ninja, ${uniques} of them uniques`)

  // One download per picture; several items can share one.
  const byImage = new Map<string, ItemRef[]>()
  for (const { item, image } of found.values()) byImage.set(image, [...(byImage.get(image) ?? []), item])

  const groups: Group[] = []
  const skipped: string[] = []
  const padded: string[] = []
  const images = [...byImage.entries()]
  for (let i = 0; i < images.length; i += BATCH) {
    await Promise.all(
      images.slice(i, i + BATCH).map(async ([image, items]) => {
        const res = await fetch(image.startsWith('http') ? image : CDN + image, { headers: { 'User-Agent': USER_AGENT } })
        if (!res.ok) {
          skipped.push(`${items.map((r) => r.name).join(', ')} (HTTP ${res.status})`)
          return
        }
        const picture = sharp(Buffer.from(await res.arrayBuffer())).ensureAlpha()
        const { width = 0, height = 0 } = await picture.metadata()
        const { w, h } = cells(image, width, height)
        const { x, y } = padding(width, height, w, h)
        if (x || y) padded.push(`${items[0].name} (${width}x${height} px, ${w}x${h} cells)`)
        const { data, info } = await picture
          .extend({ left: x, right: x, top: y, bottom: y, background: { r: 0, g: 0, b: 0, alpha: 0 } })
          .raw()
          .toBuffer({ resolveWithObject: true })
        const sig = signature({ width: info.width, height: info.height, data }, ...drawn(info.width, info.height), FINE)
        groups.push({ items, w, h, sig })
      }),
    )
  }
  if (skipped.length) console.warn(`skipped ${skipped.length}: ${skipped.join('; ')}`)
  if (padded.length) console.log(`centred in their cells ${padded.length}: ${padded.sort().join('; ')}`)

  for (const { item, file, w, h } of PICTURES) {
    const path = join(dirname(fileURLToPath(import.meta.url)), 'pictures', file)
    const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    groups.push({ items: [item], w, h, sig: signature({ width: info.width, height: info.height, data }, 0, 0, info.width, info.height, FINE) })
  }

  const file = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'icons.json')
  const before = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf-8')) as IconFile) : null

  // Keep what earlier builds found and this one did not.
  const have = new Set(groups.flatMap((g) => g.items.map(refKey)))
  let kept = 0
  for (const g of before?.size === FINE ? before.groups : []) {
    const items = g.items.filter((i) => !have.has(refKey(i)))
    kept += items.length
    if (items.length) groups.push({ items, w: g.w, h: g.h, sig: fromBase64(g.sig) })
  }

  // Different files that look the same are one group: the plugin cannot tell
  // them apart. A unique never shares one with an exchange item: the stash
  // compares with the exchange items alone.
  for (const g of groups) g.items.sort(byName)
  groups.sort((a, b) => byName(a.items[0], b.items[0]))
  const merged: Group[] = []
  for (const g of groups) {
    const same = merged.find((m) => m.w === g.w && m.h === g.h && isUnique(m) === isUnique(g) && distance(coarse(m.sig), coarse(g.sig)) < SAME_ICON)
    if (same) same.items = [...same.items, ...g.items].sort(byName)
    else merged.push(g)
  }

  const out: IconFile = {
    leagues: used,
    builtAt: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
    size: FINE,
    groups: merged.map((g) => ({ items: g.items, w: g.w, h: g.h, sig: toBase64(g.sig) })),
  }
  // Only a change of items or icons makes a new build.
  if (before && JSON.stringify(before.groups) === JSON.stringify(out.groups)) {
    console.log(`unchanged since ${before.builtAt}: ${file} not written`)
    return
  }
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, fileText(out))
  const mixed = merged.filter((g) => new Set(g.items.map((i) => i.name)).size > 1)
  const bases = merged.filter((g) => g.items.length > 1).length - mixed.length
  console.log(`${kept} items kept from the last build, ${merged.length} icons: ${mixed.length} shared by different items, ${bases} by bases of one unique → ${file}`)
  for (const g of mixed.filter((m) => m.items.some((i) => i.base))) console.log(`  shared: ${g.items.map(refKey).join(', ')}`)
}

await main()
