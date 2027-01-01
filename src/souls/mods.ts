/**
 * The modifiers the Well of Souls can offer: telling which one a line of text
 * is, and the tier or the range of its roll.
 *
 * From Well of Souls for Scalpel by sengokudaikon (MIT, see LICENSE here).
 */

import wellMods from '../data/well-mods.json'
import uniques from '../data/well-uniques.json'

type Tier = [rank: number, level: number, ranges: [number, number][]]
type Pool = Record<string, number[]>
const pools = wellMods.sets as unknown as Pool[]
const bases: Record<string, number> = wellMods.bases
const ladders = wellMods.ladders as Tier[][]

/** A prefix or a suffix. */
export type Affix = 'p' | 's'

/** What a tier can roll: a range for each number of the line. */
export interface Span {
  tier: number
  ranges: [number, number][]
  affix?: Affix
  /** The kinds of items it is for, when the item is not known. */
  kinds?: string[]
}

export interface Mod {
  id: string
  text: string
  rolls: number[]
  tiers: number[]
  /** The ranges of those tiers. Kinds of items can have other ranges for one
   *  tier, so without the item there can be more of them than tiers. */
  spans?: Span[]
  unique?: boolean
  range?: number[]
  /** The next line of a modifier that has several. */
  extra?: Mod
}

export interface Item {
  name?: string
  baseType: string
  rarity: 'Rare' | 'Unique'
}

/** `itemLevel`: leaves out the tiers it is too low for, where it is known. */
type Context = Pick<Item, 'baseType'> & Partial<Item> & { itemLevel?: number }

export function uniqueName(name: string, base: string) {
  const plain = (s: string) => s.toLowerCase().replace(/\s/g, '')
  return Object.entries(uniques).find(([title, u]) => plain(title) === plain(name) && u.base === base)?.[0]
}

/** The uniques the Well takes that are on `base`. */
export const uniquesOn = (base: string) => Object.entries(uniques).filter(([, u]) => u.base === base).map(([name]) => name)

const number = /[+-]?\d+(?:\.\d+)?/g
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/\b1s taken from mana\b/g, 'is taken from mana')
    .replace(/\s*\((?:local|jewel|weapon|desecrated|fractured)\)/g, '')
    .replace(/[’']/g, '')
    .replace(/\+#/g, '#')
    .replace(/["“”_]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+%/g, '%')
    .trim()
const key = (s: string) => normalize(s).replace(number, '#')
const specials = new Map(wellMods.special.map((s) => [key(s.key), s.tiers]))

// Preserve constants such as "within 2m" when extracting variable rolls. A
// changed distance is a different modifier, even when both have the same roll.
function pattern(text: string) {
  const normalized = normalize(text)
  const re = normalized
    .split('#')
    .map((part) => part.replace(/[.*+?^{}$()|[\]\\]/g, '\\$&'))
    .join('([+-]?\\d+(?:\\.\\d+)?)')
  return new RegExp('^' + re + '$')
}

const stats = Object.entries(wellMods.stats).map(([id, text]) => ({ id, text, key: key(text), pattern: pattern(text) }))
const byLabel = new Map<string, typeof stats>()
for (const stat of stats) byLabel.set(stat.key, [...(byLabel.get(stat.key) ?? []), stat])

/** Each once, best tier first. */
function distinct(spans: Span[]): Span[] {
  const once = new Map<string, Span>()
  for (const { tier, ranges, affix, kinds } of spans) {
    const k = JSON.stringify([tier, ranges, affix])
    const all = [...new Set([...(once.get(k)?.kinds ?? []), ...(kinds ?? [])])]
    once.set(k, { tier, ranges, ...(affix && { affix }), ...(all.length && { kinds: all }) })
  }
  return [...once.values()].sort((a, b) => a.tier - b.tier || b.ranges[0]?.[0] - a.ranges[0]?.[0] || 0)
}
const tiersOf = (spans: Span[]) => [...new Set(spans.map((s) => s.tier))].sort((a, b) => a - b)

function matchingTiers(indices: number[], text: string, rolls: number[], level: number): Span[] {
  const hits: Span[] = []
  for (const index of indices) {
    // A choice shows all lines of its modifier: a single one is no part of a hybrid.
    if (hybrids[index]) continue
    for (const [rank, required, ranges] of ladders[index]) {
      if (level && required > level) continue
      // Independent low and high rolls overlap adjacent tiers when averaged.
      if (ranges.length === rolls.length && ranges.every(([min, max], i) => rolls[i] >= min && rolls[i] <= max))
        hits.push({ tier: rank, ranges, affix: wellMods.affixes[index] as Affix })
    }
  }
  if (rolls.length === 1) {
    const special = specials.get(key(text))
    special?.forEach(({ min, max, lvl }, i) => {
      if ((!level || lvl <= level) && rolls[0] >= min && rolls[0] <= max) hits.push({ tier: special.length - i, ranges: [[min, max]] })
    })
  }
  return distinct(hits)
}

/** The ladders that are one line of a modifier of several. */
const hybrids: Record<number, string> = wellMods.hybrids

interface Part {
  text: string
  id: string
  range?: number[]
}

function uniquePattern(parts: Part[]) {
  const re = pattern(parts.map((p) => p.text).join(' '))
  return (line: string): Mod | null => {
    const input = parts[0].id.startsWith('skill.') ? line.replace(/^grants skill:\s*(?:level \d+ )?/, '') : line
    const match = re.exec(input)
    if (!match) return null
    let i = 1
    const mods: Mod[] = []
    for (const { text, id, range } of parts) {
      const rolls = range ? [Number(match[i++])] : []
      if (range && !(rolls[0] >= range[0] && rolls[0] <= range[1])) return null
      mods.push({ text, id, range, rolls, tiers: [], unique: true })
    }
    if (mods.length === 2) mods[0].extra = mods[1]
    return mods[0]
  }
}

const uniquePools = new Map(
  Object.entries(uniques).map(([name, { base, mods }]) => [
    name,
    {
      base,
      choices: mods.flatMap((parts) =>
        parts.length === 2 ? [uniquePattern(parts), uniquePattern([...parts].reverse())] : [uniquePattern(parts)],
      ),
    },
  ]),
)

function matchUnique(line: string, item: Context) {
  const pool = item.name && uniquePools.get(item.name)
  if (!pool || pool.base !== item.baseType) return null
  for (const check of pool.choices) {
    const match = check(line)
    if (match) return match
  }
  return null
}

/** The one unique that can have all three choices: likely, but not sure. */
export function possibleUnique(lines: string[]) {
  if (lines.length !== 3) return null
  const hits = []
  for (const [name, { base }] of uniquePools) {
    const item = { name, baseType: base, rarity: 'Unique' as const }
    const mods = lines.map((line) => matchMod(line, item))
    if (mods.every(Boolean)) hits.push({ name, mods })
  }
  return hits.length === 1 ? hits[0] : null
}

export function partsOf(mod: Mod): Mod[] {
  return mod.extra ? [mod, ...partsOf(mod.extra)] : [mod]
}

/** A modifier of several lines, with the order they are read in. */
interface Combo {
  parts: { text: string; id: string }[]
  tiers: [rank: number, level: number, ranges: [number, number][][]][]
  affix: Affix
  sets: number[]
}

const orders = (n: number): number[][] => (n ? orders(n - 1).flatMap((o) => Array.from({ length: n }, (_, at) => [...o.slice(0, at), n - 1, ...o.slice(at)])) : [[]])

/** By what all its lines say together, in any order. */
const combos = new Map<string, { combo: Combo; order: number[]; pattern: RegExp }[]>()
for (const combo of wellMods.combos as unknown as Combo[]) {
  for (const order of orders(combo.parts.length)) {
    const text = order.map((p) => combo.parts[p].text).join(' ')
    const same = combos.get(key(text)) ?? []
    combos.set(key(text), [...same, { combo, order, pattern: pattern(text) }])
  }
}

function matchCombo(line: string, set: number, level: number): Mod[] {
  return (combos.get(key(line)) ?? []).flatMap(({ combo, order, pattern }) => {
    const values = combo.sets.includes(set) && pattern.exec(line)
    if (!values) return []
    let at = 1
    const rolls: number[][] = []
    for (const p of order) rolls[p] = (combo.parts[p].text.match(/#/g) ?? []).map(() => Number(values[at++]))
    const fit = combo.tiers
      .filter(([, needs, ranges]) => (!level || needs <= level) && ranges.every((r, p) => r.every(([min, max], i) => rolls[p][i] >= min && rolls[p][i] <= max)))
    if (!fit.length) return []
    const [first, ...rest] = order.map((p): Mod => ({ text: combo.parts[p].text, id: combo.parts[p].id, rolls: rolls[p], tiers: fit.map(([tier]) => tier), spans: fit.map(([tier, , ranges]) => ({ tier, ranges: ranges[p], affix: combo.affix })) }))
    let last = first
    for (const mod of rest) last = last.extra = mod
    return [first]
  })
}

/** All modifiers of the bases of `set` that `raw` can be. */
function matches(raw: string, set: number, level: number): Mod[] {
  const line = normalize(raw)
  const label = key(line)
  const pool = pools[set]
  const found: Mod[] = []
  for (const stat of byLabel.get(label) ?? []) {
    const indices = pool[stat.id]
    const values = indices && stat.pattern.exec(line)
    if (!values) continue
    const rolls = values.slice(1).map(Number)
    const spans = matchingTiers(indices, stat.text, rolls, level)
    if (spans.length) found.push({ id: stat.id, text: stat.text, rolls, tiers: tiersOf(spans), spans })
  }
  return [...found, ...matchCombo(line, set, level)]
}

/** One for all of them, with the tiers of each. Where they are different stats
 *  of one wording it has none. */
function merged(found: Mod[]): Mod | null {
  if (found.length < 2) return found[0] ?? null
  const same = found.every((m) => m.id === found[0].id)
  const first = { ...found[0], id: same ? found[0].id : '', tiers: tiersOf(found.flatMap((m) => m.spans ?? [])) }
  // A modifier of several lines keeps its ranges together: they are those of the one.
  return found.some((m) => m.extra) ? first : { ...first, spans: distinct(found.flatMap((m) => m.spans ?? [])) }
}

const setOf = (item: Context): number | undefined => (Object.hasOwn(bases, item.baseType) ? bases[item.baseType] : undefined)
const everySet = pools.map((_, set) => set)

/** As `matches`, with the kind of item that has those ranges. */
function matchesOf(raw: string, set: number): Mod[] {
  const kind = wellMods.classes[set]
  return matches(raw, set, 0).map((m) => (kind && m.spans ? { ...m, spans: m.spans.map((s) => ({ ...s, kinds: [kind] })) } : m))
}

export function matchMod(raw: string, item?: Context): Mod | null {
  return item ? matchOn(raw, item) : merged(everySet.flatMap((set) => matchesOf(raw, set)))
}

function matchOn(raw: string, item: Context): Mod | null {
  if (item.rarity === 'Unique') return matchUnique(normalize(raw), item)
  const set = setOf(item)
  if (set === undefined) return null
  return merged(matches(raw, set, item.itemLevel ?? 0))
}

/** Whether the choices are prefixes or suffixes: all three are for one hidden
 *  modifier, and so the same. What only the other kind has is taken out. Null
 *  where that is not known. */
export function sameAffix(mods: (Mod | null)[]): { affix: Affix | null; mods: (Mod | null)[] } {
  const all = mods.flatMap((mod) => (mod?.spans?.length ? [mod.spans.map((s) => s.affix)] : []))
  const fit = (['p', 's'] as const).filter((a) => all.every((of) => of.some((b) => !b || b === a)))
  const affix = fit.length === 1 && all.some((of) => of.some(Boolean)) ? fit[0] : null
  const narrowed = mods.map((mod) => {
    if (!mod?.spans?.length) return mod
    const spans = mod.spans.filter((s) => !affix || !s.affix || s.affix === affix)
    // A modifier of several lines is one of the two in all its lines.
    return mod.extra ? mod : { ...mod, tiers: tiersOf(spans), spans: distinct(spans.map(({ affix: _, ...s }) => s)) }
  })
  return { affix, mods: narrowed }
}

/** What each line can be on each set of bases, and the sets that can have all
 *  that were read. */
function fitting(lines: string[]): { found: Mod[][][]; fit: number[] } {
  const found = lines.map((line) => everySet.map((set) => matchesOf(line, set)))
  const read = found.filter((of) => of.some((m) => m.length))
  return { found, fit: read.length ? everySet.filter((set) => read.every((of) => of[set].length)) : [] }
}

/** The kind of item a base is, as "One-Handed Sword". */
export function kindOf(baseType: string): string | null {
  return (Object.hasOwn(bases, baseType) && wellMods.classes[bases[baseType]]) || null
}

/** The one kind of item that can have all the choices, or null when there are more. */
export function likelyKind(lines: string[]): string | null {
  const kinds = new Set(fitting(lines).fit.map((set) => wellMods.classes[set]).filter(Boolean))
  return kinds.size === 1 ? [...kinds][0] : null
}

/** The choices of an item that is not known: only bases that can have all of
 *  them count, which often leaves one kind of item, and so one tier. */
export function matchChoices(lines: string[]): (Mod | null)[] {
  const { found, fit } = fitting(lines)
  return found.map((of) => merged((fit.length ? fit : everySet).flatMap((set) => of[set])))
}

export function tierLabel(mod: Mod | null) {
  if (mod?.unique) {
    const labels = partsOf(mod).flatMap((m) =>
      m.range ? [m.rolls[0] + '/' + (m.range[1] < 0 ? m.range[0] : m.range[1])] : [],
    )
    return labels.join(' · ') || 'Fixed'
  }
  if (!mod?.tiers.length) return 'T?'
  return mod.tiers.map((t) => 'T' + t).join('/')
}

const between = ([low, high]: [number, number]) => (low === high ? String(low) : low < 0 ? `${low} to ${high}` : `${low}–${high}`)

/** What the tiers can roll, each on its own: "min 36–49 · max 54–74". With more
 *  than one tier each has its name before it, and where kinds of items have other
 *  ranges for the same tier, the kind is said too. */
export function rangeLabels(mod: Mod | null): string[] {
  if (!mod) return []
  const parts = partsOf(mod)
  if (mod.unique) {
    const label = parts.flatMap((m) => (m.range ? [between(m.range as [number, number])] : [])).join(' · ')
    return label ? [label] : []
  }
  const spans = mod.spans ?? []
  const several = new Set(spans.map((s) => s.tier)).size < spans.length
  return spans.flatMap(({ tier, kinds = [] }, i) => {
    const kind = several && kinds.length ? ` (${kinds.slice(0, 2).join(', ')}${kinds.length > 2 ? '…' : ''})` : ''
    const label = parts
      .flatMap((m) => {
        const ranges = m.spans?.[i]?.ranges ?? []
        return ranges.length === 2 && /# to #/.test(m.text) ? [`min ${between(ranges[0])}`, `max ${between(ranges[1])}`] : ranges.map(between)
      })
      .join(' · ')
    return label ? [spans.length > 1 ? `T${tier} ${label}${kind}` : label] : []
  })
}
