import { Button, type ScalpelPluginContext, SettingSelectBox, SettingToggleBox } from '@scalpelpoe/plugin-sdk'
import { useEffect, useState } from 'react'
import { CURRENCIES, type Currency } from '../core/prices'
import { iconFile } from '../data'
import { type Config, DEFAULT_CONFIG, loadConfig, saveConfig } from '../settings'
import { FilterNote } from './FilterNote'
import { HotkeyCard } from './HotkeyCard'
import { LastReading } from './LastReading'
import { Banner, px, Section, text } from './ui'

const CURRENCY_LABEL: Record<Currency, string> = {
  auto: 'Auto',
  exalted: 'Exalted Orb',
  chaos: 'Chaos Orb',
  divine: 'Divine Orb',
}
const CURRENCY_OPTIONS = CURRENCIES.map((value) => ({ value, label: CURRENCY_LABEL[value] }))

const MIN_LABEL_OPTIONS = [0, 1, 5, 10, 50, 100].map((v) => ({ value: String(v), label: v ? `${v} exalted` : 'Nothing (show all)' }))

interface CardProps {
  cfg: Config
  set: (change: Partial<Config>) => void
}

/** `clickDismiss`: the click setting Scalpel was started with. It takes it
 *  once, when the plugin starts, so a change needs a restart. */
function GeneralCard({ cfg, set, clickDismiss }: CardProps & { clickDismiss: boolean }) {
  return (
    <Section
      title="Prices"
      action={
        <Button size="sm" onClick={() => set(DEFAULT_CONFIG)}>
          Reset all settings
        </Button>
      }
    >
      <SettingSelectBox label="Currency" value={cfg.currency} options={CURRENCY_OPTIONS} onChange={(currency) => set({ currency })} />
      <div style={text}>
        Auto shows divines from one divine up and exalted orbs below, and on the Runeshape Combinations list the currency each reward
        trades in most. Prices are poe.ninja's, for the league selected in Scalpel.
      </div>
      <SettingToggleBox
        inlineLabel
        label="Hide the prices when clicking in game"
        hint="In every window. Turn it off to keep them up while you move items; the hotkey and Esc still hide them."
        checked={cfg.dismissOnClick}
        onChange={(dismissOnClick) => set({ dismissOnClick })}
      />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div style={text}>Drag the box with the totals by its top to move it. Each window remembers its own place.</div>
        <Button size="sm" onClick={() => set({ boxSpots: {} })}>
          Reset places
        </Button>
      </div>
      <Banner tone="warn" message={cfg.dismissOnClick === clickDismiss ? null : 'Restart Scalpel to apply this change.'} />
    </Section>
  )
}

function StashCard({ cfg, set }: CardProps) {
  return (
    <Section title="Stash and inventory">
      <SettingSelectBox
        label="Hide stacks worth less than"
        value={String(cfg.minLabel)}
        options={MIN_LABEL_OPTIONS}
        onChange={(v) => set({ minLabel: Number(v) })}
      />
      <SettingToggleBox
        inlineLabel
        label="Price the inventory too"
        hint="When it is open, with a total of its own. Includes the extra slots of a Titan's Colossal Capacity."
        checked={cfg.inventory}
        onChange={(inventory) => set({ inventory })}
      />
      <SettingToggleBox
        inlineLabel
        label="Show the totals"
        hint="A box beside the stash with the totals and the most valuable stacks."
        checked={cfg.showSummary}
        onChange={(showSummary) => set({ showSummary })}
      />
      <SettingToggleBox
        inlineLabel
        label="Mark items without a price"
        hint="? for items that are not on poe.ninja's exchange or were not recognised, – for recognised ones with no price."
        checked={cfg.showUnknown}
        onChange={(showUnknown) => set({ showUnknown })}
      />
      <div style={text}>
        Labels in blue (≥) are lower bounds: uncut gems share one icon across levels, so they are valued as the cheapest of them.
      </div>
    </Section>
  )
}

function RunesCard({ cfg, set }: CardProps) {
  return (
    <Section title="Runeshape Combinations">
      <SettingToggleBox
        inlineLabel
        label="Show the price of one item"
        hint={'For stacks such as "6x", after the total.'}
        checked={cfg.showUnit}
        onChange={(showUnit) => set({ showUnit })}
      />
      <SettingToggleBox
        inlineLabel
        label="Highlight the most valuable reward"
        hint="Draws its price in green. Rewards without a price show ??? in orange."
        checked={cfg.highlightBest}
        onChange={(highlightBest) => set({ highlightBest })}
      />
    </Section>
  )
}

function SoulsCard() {
  return (
    <Section title="Well of Souls">
      <div style={text}>
        Reveal the choices, point at the item above them and press the hotkey: its tooltip tells which tiers there are. If that covers a
        choice, move the cursor off the item.
      </div>
    </Section>
  )
}

function RitualCard({ ctx }: { ctx: ScalpelPluginContext }) {
  return (
    <Section title="Ritual window">
      <div style={text}>
        Uniques are priced on their plain base (not Runemastered or Runeforged), for an ordinary roll: a very good or bad one can be worth
        more or less.
      </div>
      <FilterNote ctx={ctx} />
    </Section>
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
    <div style={{ padding: 12, overflow: 'auto', height: '100%' }}>
      <div style={{ background: 'var(--bg-card)', borderRadius: 'var(--radius)', padding: 16, display: 'flex', flexDirection: 'column', gap: 20 }}>
        <HotkeyCard ctx={ctx} />
        {cfg && (
          <>
            <GeneralCard cfg={cfg} set={set} clickDismiss={clickDismiss} />
            <StashCard cfg={cfg} set={set} />
            <RitualCard ctx={ctx} />
            <RunesCard cfg={cfg} set={set} />
            <SoulsCard />
          </>
        )}
        <LastReading ctx={ctx} />
        <div style={{ ...text, fontSize: px(10) }}>
          {iconFile.groups.length} item icons, built {iconFile.builtAt}
        </div>
      </div>
    </div>
  )
}
