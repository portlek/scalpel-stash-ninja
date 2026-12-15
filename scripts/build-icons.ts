/**
 * Builds src/data/icons.json: a signature of every item on PoE2's currency
 * exchange. Run with `npm run icons` (Node 23.6+ runs this TypeScript
 * directly). Re-run when a league adds new exchange items.
 *
 * The plugin cannot fetch these at runtime: neither poe.ninja, the trade site
 * nor the PoE CDN sends CORS headers, so a renderer cannot read them.
 *
 *   node scripts/build-icons.ts [league ...]
 *
 * The items are those poe.ninja prices on the exchange, in every softcore
 * economy league it lists (or the leagues given), plus every item the trade
 * site offers on the exchange: knowing an item poe.ninja does not price keeps
 * it from being taken for a lookalike that it does. Icons come from the trade
 * site's static data (the PoE CDN, the pictures the game draws), else from
 * poe.ninja. Items already in icons.json are kept even when neither lists
 * them any more (poe.ninja drops items nobody traded lately).
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { coarse, distance, FINE, fromBase64, signature, toBase64 } from '../src/signature.ts'

const NINJA = 'https://poe.ninja/poe2/api'
/** The trade site's exchange items, with their PoE CDN icon paths. */
const STATIC = 'https://www.pathofexile.com/api/trade2/data/static'
/** The trade API refuses requests without a descriptive user agent. */
const USER_AGENT = 'scalpel-stash-ninja icon builder (+https://github.com/portlek/scalpel-stash-ninja)'
/** Trade site categories that are not stash exchange items worth matching. */
const STATIC_SKIP = new Set(['Waystones'])
const CDN = 'https://web.poecdn.com'
/** Icon pixels per stash cell on assets.poe.ninja: 104 per cell plus a 4 px
 *  margin (1x1 icons are 108 px, 2x2 ones 212 px); a few older ones are 80 px. */
const CELL_PX = 104
const MARGIN_PX = 4
/** poe.ninja's exchange categories: the ones Scalpel prices
 *  (src/main/trade/prices.poe2.ts upstream), and newer ones. */
const TYPES = [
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
/** Icons closer than this are treated as the same picture. */
const SAME_ICON = 4

interface NinjaItem {
  id: string
  name: string
  image?: string
  category: string
}

async function json<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } })
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  return (await res.json()) as T
}

/** An icon's size in stash cells. A PoE CDN path holds it (its first segment
 *  is base64 JSON); for other images it follows from the pixel size. */
function cells(image: string, width: number, height: number): { w: number; h: number } {
  if (!image.startsWith('http')) {
    try {
      const meta = JSON.parse(Buffer.from(image.split('/')[3], 'base64url').toString())[2]
      return { w: meta.w ?? 1, h: meta.h ?? 1 }
    } catch {
      // fall through to the pixel size
    }
  }
  return { w: Math.max(1, Math.round(width / CELL_PX)), h: Math.max(1, Math.round(height / CELL_PX)) }
}

/** The part of an icon that is drawn over its stash cells. assets.poe.ninja
 *  icons carry a margin; matched against stash screenshots, the icon lines up
 *  best with its cells 1 px in from the top-left, 3 px narrower. */
function drawn(width: number, height: number): [number, number, number, number] {
  const margin = (n: number) => n > CELL_PX && (n - MARGIN_PX) % CELL_PX === 0
  return margin(width) && margin(height) ? [1, 1, width - 3, height - 3] : [0, 0, width, height]
}

/** An icon an older build stored at `size`, at FINE (each pixel repeated). */
function enlarged(sig: Uint8Array, size: number): Uint8Array {
  const out = new Uint8Array(FINE * FINE * 3)
  for (let y = 0; y < FINE; y++) {
    for (let x = 0; x < FINE; x++) {
      const from = (Math.floor((y * size) / FINE) * size + Math.floor((x * size) / FINE)) * 3
      for (let ch = 0; ch < 3; ch++) out[(y * FINE + x) * 3 + ch] = sig[from + ch]
    }
  }
  return out
}

async function leagues(): Promise<string[]> {
  const args = process.argv.slice(2)
  if (args.length) return args
  const state = await json<{ economyLeagues: { name: string; hardcore: boolean }[] }>(`${NINJA}/data/index-state`)
  return state.economyLeagues.filter((l) => !l.hardcore).map((l) => l.name)
}

/** Name to icon (a PoE CDN path) of every item the trade site's exchange offers. */
async function tradeIcons(): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  // No fallback: built from poe.ninja's icons alone, every signature would
  // change (they are other renders of the pictures).
  const body = await json<{ result: { id: string; entries: { text: string; image?: string }[] }[] }>(STATIC)
  for (const cat of body.result) {
    if (STATIC_SKIP.has(cat.id)) continue
    for (const e of cat.entries) if (e.image && !out.has(e.text)) out.set(e.text, e.image)
  }
  return out
}

async function main(): Promise<void> {
  // Name to icon: the trade site's (the game's own pictures) where it has one.
  const icon = await tradeIcons()
  const fromTrade = icon.size
  const used: string[] = []
  let ninjaOnly = 0
  for (const league of await leagues()) {
    let found = 0
    for (const type of TYPES) {
      const url = `${NINJA}/economy/exchange/current/overview?league=${encodeURIComponent(league)}&type=${type}`
      const body = await json<{ items?: NinjaItem[] }>(url).catch(() => ({ items: [] }))
      for (const item of body.items ?? []) {
        found++
        if (item.image && !icon.has(item.name)) {
          icon.set(item.name, item.image)
          ninjaOnly++
        }
      }
    }
    if (found) used.push(league)
    console.log(`${league}: ${found} items`)
  }
  console.log(`${fromTrade} items from the trade site, ${ninjaOnly} more from poe.ninja`)

  // One download per picture; several names can share one.
  const byImage = new Map<string, string[]>()
  for (const [name, image] of icon) {
    const names = byImage.get(image) ?? []
    names.push(name)
    byImage.set(image, names)
  }

  const groups: { names: string[]; sig: Uint8Array; w: number; h: number }[] = []
  const images = [...byImage.entries()]
  const BATCH = 16
  for (let i = 0; i < images.length; i += BATCH) {
    await Promise.all(
      images.slice(i, i + BATCH).map(async ([image, names]) => {
        const res = await fetch(image.startsWith('http') ? image : CDN + image, { headers: { 'User-Agent': USER_AGENT } })
        if (!res.ok) {
          console.warn(`skipped ${names.join(', ')}: HTTP ${res.status}`)
          return
        }
        const { data, info } = await sharp(Buffer.from(await res.arrayBuffer()))
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true })
        const { w, h } = cells(image, info.width, info.height)
        const sig = signature({ width: info.width, height: info.height, data }, ...drawn(info.width, info.height), FINE)
        groups.push({ names: names.sort(), sig, w, h })
      }),
    )
  }

  // Keep what earlier builds found and poe.ninja no longer lists.
  const file = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'icons.json')
  let kept = 0
  if (existsSync(file)) {
    const old = JSON.parse(readFileSync(file, 'utf-8')) as { size: number; groups: { names: string[]; w: number; h: number; sig: string }[] }
    for (const g of old.groups) {
      const names = g.names.filter((n) => !icon.has(n))
      if (!names.length) continue
      kept += names.length
      groups.push({ names, w: g.w, h: g.h, sig: old.size === FINE ? fromBase64(g.sig) : enlarged(fromBase64(g.sig), old.size) })
    }
  }

  // Different files that look the same are one group: the plugin cannot tell them apart.
  groups.sort((a, b) => a.names[0].localeCompare(b.names[0]))
  const merged: typeof groups = []
  for (const g of groups) {
    const same = merged.find((m) => m.w === g.w && m.h === g.h && distance(coarse(m.sig), coarse(g.sig)) < SAME_ICON)
    if (same) same.names = [...same.names, ...g.names].sort()
    else merged.push(g)
  }

  const out = {
    note: 'Generated by scripts/build-icons.ts from the PoE2 trade site and poe.ninja exchange items. Do not edit.',
    leagues: used,
    builtAt: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
    size: FINE,
    groups: merged.map((g) => ({ names: g.names, w: g.w, h: g.h, sig: toBase64(g.sig) })),
  }
  // Only a change of items or icons makes a new build.
  const before = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf-8')) as Partial<typeof out>) : null
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  if (before && same(before.groups, out.groups) && same(before.leagues, out.leagues)) {
    console.log(`unchanged since ${before.builtAt}: ${file} not written`)
    return
  }
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, `${JSON.stringify(out, null, 1)}\n`)
  const shared = merged.filter((g) => g.names.length > 1)
  console.log(`${icon.size} items listed, ${kept} kept from the last build, ${merged.length} icons (${shared.length} shared by several items) → ${file}`)
}

await main()
