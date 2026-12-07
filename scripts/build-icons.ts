/**
 * Builds src/data/icons.json: a signature of every item poe.ninja prices on
 * PoE2's currency exchange. Run with `npm run icons` (Node 23.6+ runs this
 * TypeScript directly). Re-run when a league adds new exchange items.
 *
 * The plugin cannot fetch these at runtime: neither poe.ninja nor the PoE CDN
 * sends CORS headers, so a renderer cannot read the icon pixels.
 *
 *   node scripts/build-icons.ts [league ...]
 *
 * Without arguments it reads every softcore economy league poe.ninja lists,
 * so items that only one league trades are still covered. Items already in
 * icons.json are kept even when poe.ninja no longer lists them (it drops
 * items nobody traded lately); their prices then come back when they do.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { distance, fromBase64, SIG, signature, toBase64 } from '../src/signature.ts'

const NINJA = 'https://poe.ninja/poe2/api'
const CDN = 'https://web.poecdn.com'
/** The exchange categories Scalpel prices (src/main/trade/prices.poe2.ts upstream). */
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
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  return (await res.json()) as T
}

async function leagues(): Promise<string[]> {
  const args = process.argv.slice(2)
  if (args.length) return args
  const state = await json<{ economyLeagues: { name: string; hardcore: boolean }[] }>(`${NINJA}/data/index-state`)
  return state.economyLeagues.filter((l) => !l.hardcore).map((l) => l.name)
}

async function main(): Promise<void> {
  const byName = new Map<string, NinjaItem & { type: string }>()
  const used: string[] = []
  for (const league of await leagues()) {
    let found = 0
    for (const type of TYPES) {
      const url = `${NINJA}/economy/exchange/current/overview?league=${encodeURIComponent(league)}&type=${type}`
      const body = await json<{ items?: NinjaItem[] }>(url).catch(() => ({ items: [] }))
      for (const item of body.items ?? []) {
        found++
        if (item.image && !byName.has(item.name)) byName.set(item.name, { ...item, type })
      }
    }
    if (found) used.push(league)
    console.log(`${league}: ${found} items`)
  }

  // One download per picture; several names can share one.
  const byImage = new Map<string, string[]>()
  for (const item of byName.values()) {
    const names = byImage.get(item.image!) ?? []
    names.push(item.name)
    byImage.set(item.image!, names)
  }

  const groups: { names: string[]; sig: Uint8Array; w: number; h: number }[] = []
  const images = [...byImage.entries()]
  const BATCH = 16
  for (let i = 0; i < images.length; i += BATCH) {
    await Promise.all(
      images.slice(i, i + BATCH).map(async ([image, names]) => {
        const res = await fetch(CDN + image)
        if (!res.ok) {
          console.warn(`skipped ${names.join(', ')}: HTTP ${res.status}`)
          return
        }
        const { data, info } = await sharp(Buffer.from(await res.arrayBuffer()))
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true })
        // The image path's first segment is base64 JSON with the size in cells.
        let w = 1
        let h = 1
        try {
          const meta = JSON.parse(Buffer.from(image.split('/')[3], 'base64url').toString())[2]
          w = meta.w ?? 1
          h = meta.h ?? 1
        } catch {
          // keep 1x1
        }
        const sig = signature({ width: info.width, height: info.height, data })
        groups.push({ names: names.sort(), sig, w, h })
      }),
    )
  }

  // Keep what earlier builds found and poe.ninja no longer lists.
  const file = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'icons.json')
  let kept = 0
  if (existsSync(file)) {
    const old = JSON.parse(readFileSync(file, 'utf-8')) as { groups: { names: string[]; w: number; h: number; sig: string }[] }
    for (const g of old.groups) {
      const names = g.names.filter((n) => !byName.has(n))
      if (!names.length) continue
      kept += names.length
      groups.push({ names, w: g.w, h: g.h, sig: fromBase64(g.sig) })
    }
  }

  // Different files that look the same are one group: the plugin cannot tell them apart.
  groups.sort((a, b) => a.names[0].localeCompare(b.names[0]))
  const merged: typeof groups = []
  for (const g of groups) {
    const same = merged.find((m) => m.w === g.w && m.h === g.h && distance(m.sig, g.sig) < SAME_ICON)
    if (same) same.names = [...same.names, ...g.names].sort()
    else merged.push(g)
  }

  const out = {
    note: 'Generated by scripts/build-icons.ts from poe.ninja PoE2 exchange items. Do not edit.',
    leagues: used,
    builtAt: new Date().toISOString().slice(0, 10),
    size: SIG,
    groups: merged.map((g) => ({ names: g.names, w: g.w, h: g.h, sig: toBase64(g.sig) })),
  }
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, `${JSON.stringify(out, null, 1)}\n`)
  const shared = merged.filter((g) => g.names.length > 1)
  console.log(`${byName.size} items listed, ${kept} kept from the last build, ${merged.length} icons (${shared.length} shared by several items) → ${file}`)
}

await main()
