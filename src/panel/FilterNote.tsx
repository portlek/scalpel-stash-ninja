import { Button, type ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { useEffect, useState } from 'react'
import { readRitualFilter, RITUAL_FILTER_KEY, RITUAL_FILTER_SECTION, type RitualFilter } from '../ritual/filter'
import { Banner, text } from './ui'

/** Warns while the game applies the item filter to the Ritual window. */
export function FilterNote({ ctx }: { ctx: ScalpelPluginContext }) {
  const [filter, setFilter] = useState<{ state: RitualFilter; path?: string } | null>(null)
  const check = () => void readRitualFilter(ctx).then(setFilter)
  useEffect(() => {
    check()
    try {
      return ctx.gameConfig.onChange(check)
    } catch {
      return undefined
    }
  }, [])

  if (!filter) return null
  const recheck = (
    <div style={{ marginTop: 6 }}>
      <Button size="sm" onClick={check}>
        Check again
      </Button>
    </div>
  )
  if (filter.state === 'off') return <div style={text}>Your item filter is not applied to the Ritual window: every reward can be priced.</div>
  if (filter.state === 'unknown') {
    return (
      <div style={text}>
        Could not check whether your item filter is applied to the Ritual window (the game's config file was not found, or has no such
        setting). If rewards you can afford are greyed out there, it is, and they may not get an exact price: set{' '}
        <code>{RITUAL_FILTER_KEY}=false</code> in the game's config file.
        {recheck}
      </div>
    )
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <Banner tone="warn" message="Your item filter is applied to the Ritual window" />
      <div style={text}>
        Rewards your filter hides are greyed out there. Without its colours a reward can look like another one, so it may get a price range,
        or none. To price every reward:
        <ol style={{ margin: '6px 0', paddingLeft: 18, listStyle: 'decimal' }}>
          <li>Close the game (it overwrites this file when it exits).</li>
          <li>
            Open <code style={{ userSelect: 'text', wordBreak: 'break-all' }}>{filter.path}</code>
          </li>
          <li>
            Under <code>{RITUAL_FILTER_SECTION}</code>, set <code style={{ userSelect: 'text' }}>{RITUAL_FILTER_KEY}=false</code>
          </li>
          <li>Save the file and start the game again.</li>
        </ol>
        {recheck}
      </div>
    </div>
  )
}
