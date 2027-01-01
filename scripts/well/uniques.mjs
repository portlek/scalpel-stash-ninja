// Match only modifiers from each unique's own families. Two of the uniques
// share a class, and normal rares on these bases have different roll ranges.
import { readFileSync, writeFileSync } from 'node:fs'
import { fetchJSON, modCommit, modData } from './sources.mjs'

const commit = modCommit(JSON.parse(readFileSync('src/data/well-mods.json', 'utf8')).commit)
const source = process.argv[2]
const [pools, siteStats, data] = await Promise.all([
  modData(commit, 'mod-pools'),
  modData(commit, 'site-stats'),
  source ? JSON.parse(readFileSync(source, 'utf8')) : fetchJSON('https://repoe-fork.github.io/poe2/mods.json'),
])
const names = new Map(siteStats.map(({ id, text }) => [id, text]))
const plain = (text) => text.replace(/\[(?:[^|\]]+\|)?([^\]]+)\]/g, '$1')
function textKey(text) {
  return plain(text)
    .toLowerCase()
    .replace(/[+-]?(?:\(-?[\d.]+--?[\d.]+\)|\d+(?:[.,]\d+)*|#)/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/ \((?:local|global)\)$/, '')
}
const opposite = {
  reduced: 'increased',
  increased: 'reduced',
  more: 'less',
  less: 'more',
  faster: 'slower',
  slower: 'faster',
}
const flipped = (text) => text.replace(/\b\w+\b/g, (w) => (Object.hasOwn(opposite, w) ? opposite[w] : w))
const families = {
  'Heart of the Well': /^UniqueHeart(Prefix|Suffix)/,
  'Grip of Kulemak': /^PassageUnique(?!AmanamuReducedMovementPenalty)/,
  'The Unborn Lich': /^(UniqueKulemak|AbyssModStaff)/,
  'The Watcher in the Dark': /^UniqueWatcherVeiled/,
  'Undying Hate': /^HistoricAbyssJewel/,
}

// Identical trade labels can have separate local, global and jewel IDs.
// These are the global/jewel tradeHashes in PoB's ModItemExclusive and ModVeiled.
const preferred = new Set(['stat_1416406066', 'stat_3981240776', 'stat_1604736568', 'stat_587431675'])
function statIndex(slot) {
  const index = new Map()
  let i = 0
  for (const delta of pools.sets[slot]) {
    const id = pools.ids[(i += delta)]
    if (!id.startsWith('explicit.')) continue
    const key = textKey(names.get(id)).replace(/ \(jewel\)$/, '')
    // Don't pick arbitrarily when two trade stats have the same wording.
    const tail = id.slice('explicit.'.length)
    if (!preferred.has(index.get(key))) index.set(key, index.has(key) && !preferred.has(tail) ? '' : tail)
  }
  return index
}

function part(raw, index) {
  const key = textKey(raw)
  const reverse = !index.has(key) && index.has(flipped(key))
  const id = index.get(reverse ? flipped(key) : key)
  if (!id) throw Error('Check trade mapping for ' + raw)
  let range
  const text = raw.replace(/([+-]?)\((\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)\)/g, (_, sign, a, b) => {
    if (range) throw Error('Multiple ranges in ' + raw)
    const factor = sign === '-' ? -1 : 1
    range = [Number(a) * factor, Number(b) * factor].sort((x, y) => x - y)
    return '#'
  })
  return { text, id, range, reverse: reverse || undefined }
}

const output = {}
for (const [name, family] of Object.entries(families)) {
  const entries = Object.entries(pools.uniques[name])
  if (entries.length !== 1) throw Error('Check base of ' + name)
  const [[base, slot]] = entries
  const index = statIndex(slot)
  const mods = []
  for (const [id, mod] of Object.entries(data)) {
    if (!family.test(id)) continue
    // Some AbyssModStaff rows are disabled or only roll on wands.
    if (id.startsWith('AbyssModStaff') && !mod.spawn_weights.some(({ tag, weight }) => tag === 'staff' && weight > 0))
      continue
    if (mod.text) {
      // Indented continuations are soft wraps. Other breaks join hybrid stats.
      const parts = plain(mod.text).replace(/\n /g, ' ').split('\n')
      if (parts.length > 2) throw Error('Check hybrid ' + id)
      mods.push(parts.map((line) => part(line.trim(), index)))
    } else if (mod.grants_skill_gems.length && mod.spawn_weights.some((x) => x.weight > 0)) {
      const skill = id.match(/^UniqueKulemak(His\w+)_\d+$/)?.[1]
      if (!skill) throw Error(id)
      const text = skill.replace(/([a-z])([A-Z])/g, '$1 $2')
      const trade = [...names].find(
        ([key, label]) => key.startsWith('skill.') && label === 'Grants Skill: Level # ' + text,
      )
      if (!trade) throw Error('Check skill mapping for ' + text)
      mods.push([{ text, id: trade[0] }])
    }
  }
  if (!mods.length) throw Error('No mods found for ' + name)
  output[name] = { base, mods }
  process.stdout.write([name, base, mods.length].join(' ') + '\n')
}
writeFileSync('src/data/well-uniques.json', JSON.stringify(output) + '\n')
