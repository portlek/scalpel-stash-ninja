import { execFileSync } from 'node:child_process'

// Refresh is a maintainer operation. Normal installs, builds and scans use
// the JSON files already in src/data, without a Scalpel checkout or API token.
export function modCommit(pinned) {
  const commit =
    pinned ??
    execFileSync(
      'git',
      ['ls-remote', '--exit-code', 'https://github.com/scalpelpoe/scalpel.git', 'refs/heads/mod-data'],
      { encoding: 'utf8' },
    ).split(/\s/)[0]
  if (!/^[0-9a-f]{40}$/.test(commit)) throw Error('Expected the full Scalpel mod-data commit ID')
  return commit
}

export async function fetchJSON(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60000) })
  if (!response.ok) throw Error(url + ' returned ' + response.status)
  return response.json()
}

const raw = 'https://raw.githubusercontent.com/scalpelpoe/scalpel/'
export function modData(commit, name) {
  return fetchJSON(raw + commit + '/' + name + '-poe2.json')
}
export function tierData(name) {
  const ref = '6031151ea1b1c9dd1db4b7d492ceb3bac569ad10'
  return fetchJSON(raw + ref + '/src/shared/data/tiers/' + name + '-poe2.json')
}
