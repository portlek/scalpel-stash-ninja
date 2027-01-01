// Reuse the trade extension's validated base pools, English stat IDs and tier
// numbering. The host does not expose them to v1 plugins at runtime.
import { writeFileSync } from 'node:fs'
import { modCommit, modData, tierData } from './sources.mjs'

const commit = modCommit(process.argv[2])
const [pools, tiers, special, stream, siteStats] = await Promise.all([
  modData(commit, 'mod-pools'),
  modData(commit, 'mod-tiers'),
  tierData('desecrated'),
  tierData('stream-tiers'),
  modData(commit, 'site-stats'),
])
if ([pools, tiers, special, stream].some((x) => x.schemaVersion !== 1)) throw Error('Check the new mod data schema')
const names = new Map(siteStats.map(({ id, text }) => [id, text]))
// Of each ladder: p for a prefix, s for a suffix.
const affixes = tiers.ladders.map((l) => l.affix)
const ladders = tiers.ladders.map((l) =>
  l.tiers.map(([tier, , level, min, max, display]) => {
    // Trade averages added damage. Its display column retains the two separate rolls.
    const ranges = display.includes('·')
      ? display.split(' · ').map((part) => {
          const [lo, hi = lo] = part.split('–').map(Number)
          if (!Number.isFinite(lo + hi)) throw Error(display)
          return [lo, hi]
        })
      : [[min, max]]
    return [tier, level, ranges]
  }),
)

// The same Abyss stat can have very different rolls on e.g. crossbows and
// quivers. The stream dataset retains the slot and the *displayed* values.
// A named Abyss mod is a single tier in its own slot.
const slots = {
  '1HMace': ['onemace'],
  '2HMace': ['twomace'],
  AllMaces: ['onemace', 'twomace'],
  '1HSword': ['onesword'],
  '2HSword': ['twosword'],
  ArmourJewellery: ['armour', 'accessory'],
  BodyArmour: ['chest'],
  BodyShield: ['chest', 'shield'],
  BootsAndBelt: ['boots', 'belt'],
  BowSpear: ['bow', 'spear'],
  GenWeapon: ['weapon'],
  Helm: ['helmet'],
  Quarterstaff: ['warstaff'],
  RadiusJewel: ['jewel'],
  RingAmulet: ['ring', 'amulet'],
  // FourCat spans multiple item categories. The trade pool already restricts it.
  FourCat: [''],
}
const number = /\d+(?:\.\d+)?/g
const keyOf = (text) =>
  text
    .toLowerCase()
    .replace(/\s*\((?:local|jewel|weapon|desecrated|fractured)\)/g, '')
    .replace(/[’']/g, '')
    .replace(/\+?#/g, '#')
    .replace(number, '#')
    .trim()
const abyss = new Map()
// Those of more than one line, each with a stat of its own.
const abyssCombos = []
for (const [id, indices] of Object.entries(stream.families)) {
  const family = /^AbyssMod(.+?)(?:Amanamu|Kurgal|Ulaman|Prefix|Suffix)/.exec(id)?.[1]
  if (!family) continue
  for (const i of indices) {
    const mod = stream.mods[i]
    if (!mod.t) continue
    // A break inside a single stat is a soft wrap.
    const lines = mod.s.length > 1 ? mod.t.split('\n') : [mod.t.replaceAll('\n', ' ')]
    if (lines.length > 1) {
      if (lines.length !== mod.s.length) throw Error(mod.t)
      abyssCombos.push({ slots: slots[family] ?? [family.toLowerCase()], level: mod.l, affix: mod.a, lines: lines.map((line, n) => comboLine(line, mod.s[n][0])) })
      continue
    }
    const text = lines[0].replace(/\[(?:[^|\]]+\|)?([^\]]+)\]/g, '$1')
    const ranges = []
    const template = text.replace(/\+?(?:\(([\d.]+)-([\d.]+)\)|(\d+(?:\.\d+)?))/g, (_, low, high, fixed) => {
      const a = Number(fixed ?? low),
        b = Number(fixed ?? high)
      if (!Number.isFinite(a + b)) throw Error(text)
      ranges.push([Math.min(a, b), Math.max(a, b)])
      return '#'
    })
    const key = keyOf(template)
    if (!abyss.has(key)) abyss.set(key, [])
    abyss.get(key).push({ slots: slots[family] ?? [family.toLowerCase()], level: mod.l, affix: mod.a, ranges })
  }
}
const fits = (slots, leaf) =>
  slots.some((slot) => !slot || leaf.split('.').includes(slot) || (slot === 'shield' && /shield$|\.(?:buckler|targe)$/.test(leaf)))
const byStat = new Map()
function abyssLadders(text, leaf) {
  if (!byStat.has(text)) {
    const parts = text.match(/#|\d+(?:\.\d+)?/g) ?? []
    const entries = []
    for (const { slots, level, affix, ranges } of abyss.get(keyOf(text)) ?? []) {
      if (parts.length !== ranges.length || parts.some((p, i) => p !== '#' && ranges[i].some((v) => v !== Number(p))))
        continue
      const rolls = ranges.filter((_, i) => parts[i] === '#')
      affixes.push(affix)
      entries.push({ slots, index: ladders.push([[1, level, rolls]]) - 1 })
    }
    byStat.set(text, entries)
  }
  return byStat
    .get(text)
    .filter((entry) => fits(entry.slots, leaf))
    .map((entry) => entry.index)
}

// One modifier of several lines: what each says, with its stat, and its tiers
// with the ranges of every line. A stat may be the opposite of what is said.
function comboLine(raw, stat) {
  const ranges = []
  const text = raw
    .replace(/\[(?:[^|\]]+\|)?([^\]]+)\]/g, '$1')
    .replace(/\+?\(([\d.]+)-([\d.]+)\)/g, (_, a, b) => {
      ranges.push([Number(a), Number(b)].sort((x, y) => x - y))
      return '#'
    })
  return { text, ranges, local: stat.startsWith('local_') }
}
const opposite = (text) => text.replace(/\b(reduced|increased|less|more)\b/, (w) => ({ reduced: 'increased', increased: 'reduced', less: 'more', more: 'less' })[w])
const combos = []
const comboIndex = new Map()
function addCombo(parts, tiers, affix, set) {
  const key = JSON.stringify([parts, tiers, affix])
  if (!comboIndex.has(key)) comboIndex.set(key, combos.push({ parts, tiers, affix, sets: [] }) - 1)
  const { sets } = combos[comboIndex.get(key)]
  if (!sets.includes(set)) sets.push(set)
}
const unmapped = new Set()
const partial = []
function addAbyssCombos(ids, leaf, set) {
  for (const combo of abyssCombos) {
    if (!fits(combo.slots, leaf)) continue
    const parts = combo.lines.map(({ text, local }) => {
      const find = (said) => {
        const same = ids.filter((id) => keyOf(names.get(id)) === keyOf(said))
        return same.length < 2 ? same[0] : same.find((id) => /\(Local\)/.test(names.get(id)) === local)
      }
      const id = find(text)
      const other = id ? undefined : find(opposite(text))
      return { text, id: (id ?? other)?.slice('desecrated.'.length) ?? '', ...(other && { reverse: true }) }
    })
    const tier = [[1, combo.level, combo.lines.map((l) => l.ranges)]]
    if (parts.every((p) => p.id)) {
      combo.found = true
      addCombo(parts, tier, combo.affix, set)
    } else if (parts.some((p) => p.id)) partial.push([combo, parts, tier, set])
  }
}
// Where the trade site words one of the lines in another way there is still the
// tier.
function addPartial() {
  for (const [combo, parts, tier, set] of partial) {
    if (combo.found) continue
    for (const p of parts) if (!p.id) unmapped.add(p.text)
    addCombo(parts, tier, combo.affix, set)
  }
}
// The ordinary ones: a ladder for each stat, which names the others. The tiers
// of one modifier have the same name and level in all of them.
function addCombos(allowed, ids, set) {
  const groups = new Map()
  for (const [k, indices] of Object.entries(allowed)) {
    const tail = tiers.stats[k]
    const text = names.get('explicit.' + tail)
    for (const i of indices) {
      const l = tiers.ladders[i]
      if (!l.with || l.source || !text) continue
      const all = [text, ...l.with.split(', ')].map(keyOf).sort()
      const key = l.affix + all.join('+')
      if (!groups.has(key)) groups.set(key, { all, lines: new Map() })
      const { lines } = groups.get(key)
      const at = keyOf(text) + i
      // The same ladder under several stats of one wording: which of them it is, is not known.
      const known = ids.includes('desecrated.' + tail) ? tail : ''
      const had = lines.get(at)
      lines.set(at, { text, key: keyOf(text), i, id: !had ? known : had.id && known ? '' : had.id || known })
    }
  }
  for (const { all, lines } of groups.values()) {
    const by = all.map((key) => [...lines.values()].filter((l) => l.key === key))
    if (by.some((l) => !l.length)) {
      unmapped.add(all.join(' + ') + ': only ' + [...lines.values()].map((l) => l.key).join(', '))
      continue
    }
    for (const of of by.reduce((sofar, next) => sofar.flatMap((s) => next.map((n) => [...s, n])), [[]])) {
      const rows = tiers.ladders[of[0].i].tiers.flatMap(([rank, name, level], n) => {
        const at = of.map(({ i }) => tiers.ladders[i].tiers.findIndex((t) => t[1] === name && t[2] === level))
        return at.includes(-1) ? [] : [[rank, level, of.map(({ i }, p) => ladders[i][p ? at[p] : n][2])]]
      })
      if (rows.length) addCombo(of.map(({ id, text }) => ({ text, id })), rows, tiers.ladders[of[0].i].affix, set)
    }
  }
}

// Stats of one wording: [global, local]. A weapon's own is the local one. The
// global ones are those uniques.mjs prefers.
const twins = [
  ['stat_587431675', 'stat_2375316951'], // #% increased Critical Hit Chance
  ['stat_1416406066', 'stat_3984865854'], // #% increased Spirit
]
function dropTwins(set, leaf) {
  for (const [global, local] of twins) if (set[global] && set[local]) delete set[leaf.startsWith('weapon.') ? global : local]
  if (set.stat_3981240776) delete set.stat_2704225257 // # to Spirit
}

const stats = {}
const sets = []
const classes = []
const bases = {}
const seen = new Map()
for (const [name, [leaf, poolIndex]] of Object.entries(pools.bases)) {
  let n = 0
  const ids = pools.sets[poolIndex]
    .map((delta) => pools.ids[(n += delta)])
    .filter((id) => /^desecrated\.stat_\d+$/.test(id))
  if (!ids.length) continue
  const slot = tiers.bases[name]?.[1]
  const key = ids.join(',') + '|' + slot + '|' + leaf
  if (!seen.has(key)) {
    const allowed = tiers.sets[slot] ?? {}
    const set = {}
    for (const id of ids) {
      const tail = id.slice('desecrated.'.length)
      const text = names.get(id)
      if (!text || !names.has('explicit.' + tail)) continue
      stats[tail] = text
      set[tail] = (allowed[tiers.stats.indexOf(tail)] ?? []).filter((i) => !tiers.ladders[i].source)
      set[tail].push(...abyssLadders(text, leaf ?? ''))
    }
    classes.push(pools.categories[leaf]?.label ?? '')
    dropTwins(set, leaf ?? '')
    const index = sets.push(set) - 1
    seen.set(key, index)
    addAbyssCombos(ids, leaf ?? '', index)
    addCombos(allowed, ids, index)
  }
  bases[name] = seen.get(key)
}
addPartial()
if (!Object.hasOwn(bases, 'Bleak Crossbow') || Object.keys(stats).length < 400) throw Error('Incomplete data')
const data = {
  commit,
  bases,
  sets,
  classes,
  stats,
  ladders,
  affixes: affixes.join(''),
  combos,
  hybrids: Object.fromEntries(tiers.ladders.flatMap((l, i) => (l.with ? [[i, l.with]] : []))),
  special: special.mods.filter((m) => !abyss.has(keyOf(m.key))),
}
writeFileSync('src/data/well-mods.json', JSON.stringify(data) + '\n')
process.stdout.write(Object.keys(bases).length + ' bases, ' + Object.keys(stats).length + ' stats, ' + combos.length + ' of several lines\n')
if (unmapped.size) process.stdout.write('Without a stat:\n  ' + [...unmapped].join('\n  ') + '\n')
