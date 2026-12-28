import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PLUGIN_ID = 'scalpel-stash-ninja'
const distDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist')
// Scalpel's user data: %APPDATA%\Scalpel on Windows, ~/.config/scalpel on Linux.
const userData =
  process.platform === 'win32'
    ? join(process.env.APPDATA || join(homedir(), 'AppData', 'Roaming'), 'Scalpel')
    : join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'scalpel')
const pluginsRoot = join(userData, 'plugins')
const destDir = join(pluginsRoot, PLUGIN_ID)

function addId(listPath, id) {
  let ids = []
  if (existsSync(listPath)) {
    try {
      const raw = JSON.parse(readFileSync(listPath, 'utf-8'))
      if (Array.isArray(raw)) ids = raw.filter((x) => typeof x === 'string')
    } catch {
      ids = []
    }
  }
  if (!ids.includes(id)) ids.push(id)
  mkdirSync(pluginsRoot, { recursive: true })
  writeFileSync(listPath, JSON.stringify(ids))
}

/** Lists the plugin as unpacked, with the folder it came from: that is what
 *  Scalpel's Reload button copies again. Entries are ids or { id, sourceDir }. */
function addUnpacked(listPath, id, sourceDir) {
  let entries = []
  if (existsSync(listPath)) {
    try {
      const raw = JSON.parse(readFileSync(listPath, 'utf-8'))
      if (Array.isArray(raw)) entries = raw.filter((e) => (typeof e === 'string' ? e : e?.id) !== id)
    } catch {
      entries = []
    }
  }
  writeFileSync(listPath, JSON.stringify([...entries, { id, sourceDir }]))
}

if (!existsSync(join(distDir, 'manifest.json')) || !existsSync(join(distDir, 'plugin.js'))) {
  console.error('dist/ is missing manifest.json or plugin.js — run npm run build first')
  process.exit(1)
}

mkdirSync(destDir, { recursive: true })
for (const name of readdirSync(distDir)) {
  copyFileSync(join(distDir, name), join(destDir, name))
}

addId(join(pluginsRoot, 'installed.json'), PLUGIN_ID)
addUnpacked(join(pluginsRoot, 'unpacked.json'), PLUGIN_ID, distDir)

console.log(`Installed ${PLUGIN_ID} → ${destDir}`)
console.log('Restart Scalpel. The hotkey is Ctrl+R unless that is taken: see the Stash Ninja tab.')
