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

if (!existsSync(join(distDir, 'manifest.json')) || !existsSync(join(distDir, 'plugin.js'))) {
  console.error('dist/ is missing manifest.json or plugin.js — run npm run build first')
  process.exit(1)
}

mkdirSync(destDir, { recursive: true })
for (const name of readdirSync(distDir)) {
  copyFileSync(join(distDir, name), join(destDir, name))
}

addId(join(pluginsRoot, 'installed.json'), PLUGIN_ID)
addId(join(pluginsRoot, 'unpacked.json'), PLUGIN_ID)

console.log(`Installed ${PLUGIN_ID} → ${destDir}`)
console.log('Restart Scalpel, then set a hotkey in the Stash Ninja tab.')
