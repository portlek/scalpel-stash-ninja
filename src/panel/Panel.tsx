import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { type CSSProperties, useEffect, useState } from 'react'
import { COLOR } from '../core/draw'
import { CURRENCIES, type Currency } from '../core/prices'
import { iconFile } from '../data'
import { type Config, DEFAULT_CONFIG, loadConfig, saveConfig } from '../settings'
import { FilterNote } from './FilterNote'
import { HotkeyCard } from './HotkeyCard'
import { LastReading } from './LastReading'
import { Card, Check, LinkButton, text } from './ui'

const CURRENCY_LABEL: Record<Currency, string> = {
  auto: 'Auto (divines from one divine up, else exalted orbs)',
  exalted: 'Exalted Orb',
  chaos: 'Chaos Orb',
  divine: 'Divine Orb',
}

const MIN_LABEL_STEPS = [0, 1, 5, 10, 50, 100]

const column: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 8 }

interface CardProps {
  cfg: Config
  set: (change: Partial<Config>) => void
}

/** `clickDismiss`: the click setting Scalpel was started with. It takes it
 *  once, when the plugin starts, so a change needs a restart. */
function GeneralCard({ cfg, set, clickDismiss }: CardProps & { clickDismiss: boolean }) {
  return (
    <Card title="Prices" action={<LinkButton onClick={() => set(DEFAULT_CONFIG)}>Reset all settings</LinkButton>}>
      <div style={{ ...text, marginBottom: 8 }}>
        They come from the poe.ninja snapshot Scalpel keeps for Price Check, for the league selected in Scalpel. On the Runeshape
        Combinations list, Auto shows each reward in the currency it trades in most.
      </div>
      <div style={column}>
        {CURRENCIES.map((c) => (
          <label key={c} style={{ display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer' }}>
            <input type="radio" name="currency" checked={cfg.currency === c} onChange={() => set({ currency: c })} />
            <span>{CURRENCY_LABEL[c]}</span>
          </label>
        ))}
        <Check
          checked={cfg.dismissOnClick}
          onChange={(dismissOnClick) => set({ dismissOnClick })}
          title="Hide the prices when clicking in game"
          note={
            cfg.dismissOnClick === clickDismiss ? 'In every window. Turn it off to keep them up while you move items; the hotkey and Esc still hide them.' : <span style={{ color: COLOR.warn }}>Restart Scalpel to apply this change.</span>
          }
        />
      </div>
    </Card>
  )
}

function StashCard({ cfg, set }: CardProps) {
  return (
    <Card title="Stash and inventory">
      <div style={column}>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span>Hide stacks worth less than</span>
          <select
            value={cfg.minLabel}
            onChange={(e) => set({ minLabel: Number(e.target.value) })}
            style={{ background: 'var(--bg, #0e1014)', color: 'inherit', border: '1px solid var(--border, #2a2f38)', borderRadius: 4 }}
          >
            {MIN_LABEL_STEPS.map((v) => (
              <option key={v} value={v}>
                {v === 0 ? 'nothing (show all)' : `${v} exalted`}
              </option>
            ))}
          </select>
        </label>
        <Check
          checked={cfg.inventory}
          onChange={(inventory) => set({ inventory })}
          title="Price the inventory too"
          note="When the inventory is open, with a total of its own. Includes the extra slots of a Titan's Colossal Capacity."
        />
        <Check
          checked={cfg.showSummary}
          onChange={(showSummary) => set({ showSummary })}
          title="Show the totals"
          note="The total and the most valuable stacks of the stash tab and of the inventory, in a box beside the stash."
        />
        <Check
          checked={cfg.showUnknown}
          onChange={(showUnknown) => set({ showUnknown })}
          title="Mark items without a price"
          note="A ? on items that are not on poe.ninja's exchange or were not recognised, a – on recognised items with no price."
        />
        <div style={text}>
          Every item poe.ninja tracks on the currency exchange is priced, in any tab type. Labels in blue (≥) are lower bounds: uncut gems
          share one icon across levels, so they are valued as the cheapest of them.
        </div>
      </div>
    </Card>
  )
}

function RunesCard({ cfg, set }: CardProps) {
  return (
    <Card title="Runeshape Combinations">
      <div style={column}>
        <Check
          checked={cfg.showUnit}
          onChange={(showUnit) => set({ showUnit })}
          title="Show the price of one item"
          note={'For stacks such as "6x", after the total.'}
        />
        <Check
          checked={cfg.highlightBest}
          onChange={(highlightBest) => set({ highlightBest })}
          title="Highlight the most valuable reward"
          note="Draws its price in green. Rewards without a price show ??? in orange."
        />
      </div>
    </Card>
  )
}

function RitualCard({ ctx }: { ctx: ScalpelPluginContext }) {
  return (
    <Card title="Ritual window">
      <div style={column}>
        <div style={text}>
          Uniques are priced on their plain base (not Runemastered or Runeforged), for an ordinary roll: a very good or bad one can be worth
          more or less.
        </div>
        <FilterNote ctx={ctx} />
      </div>
    </Card>
  )
}

export function Panel({ ctx, clickDismiss }: { ctx: ScalpelPluginContext; clickDismiss: boolean }) {
  const [cfg, setCfg] = useState<Config | null>(null)
  useEffect(() => {
    void loadConfig(ctx).then(setCfg)
  }, [])
  const set = (change: Partial<Config>) => {
    setCfg((c) => c && { ...c, ...change })
    void saveConfig(ctx, change)
  }

  return (
    <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12, overflow: 'auto', height: '100%' }}>
      <HotkeyCard ctx={ctx} />
      {cfg && (
        <>
          <GeneralCard cfg={cfg} set={set} clickDismiss={clickDismiss} />
          <StashCard cfg={cfg} set={set} />
          <RitualCard ctx={ctx} />
          <RunesCard cfg={cfg} set={set} />
        </>
      )}
      <LastReading ctx={ctx} />
      <div style={{ ...text, fontSize: 11 }}>
        {iconFile.groups.length} item icons, built {iconFile.builtAt}
      </div>
    </div>
  )
}
