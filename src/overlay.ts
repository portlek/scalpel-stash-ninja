/** The annotation overlay: capture the game, find out which window is open, and have it priced. */

import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { openCapture } from './core/capture'
import { COLOR, el, TOAST } from './core/draw'
import { getSnapshot, priceBook } from './core/prices'
import { ShiftMemory } from './core/shift'
import { mountStatus, painted } from './core/status'
import { stashIcons } from './data'
import { saveReading } from './diagnostics'
import { priceExchange } from './exchange/overlay'
import { type Found, findWindow, wholeFrame } from './find-window'
import { gameSettingsLine } from './game-settings'
import { priceRitual } from './ritual/overlay'
import { priceRunes } from './runes/overlay'
import { ms, type Report, type Session } from './session'
import { loadConfig } from './settings'
import { priceCovered, priceSouls } from './souls/overlay'
import { priceStash } from './stash/overlay'

const NOTHING_OPEN = (withInventory: boolean) =>
  `Stash Ninja: nothing to price on screen. Open a stash tab${withInventory ? ', your inventory' : ''}, the Ritual window, the Runeshape Combinations list, the item list of the Currency Exchange or the choices of the Well of Souls, then press the hotkey.`

async function getPrices(ctx: ScalpelPluginContext): Promise<Awaited<Session['prices']>> {
  const snap = await getSnapshot(ctx)
  const book = priceBook(snap.prices, ctx.getPoeVersion())
  const from = snap.updatedAt ? `from ${new Date(snap.updatedAt).toLocaleTimeString()}` : '(not fetched yet)'
  return { book, about: `league ${ctx.getLeague()}, ${book.size} prices ${from}, 1 div = ${book.rates.divine?.toFixed(1) ?? '?'} ${book.base}` }
}

/** Reads and prices the window that was found; null when there was nothing to say. */
async function price(s: Session, found: Found): Promise<Report | null> {
  switch (found.window) {
    case 'ritual':
      return priceRitual(s, found.frame)
    case 'runes': {
      const report = await priceRunes(s, found.frame, found.part, found.list, !!found.otherwise)
      return report || !found.otherwise || !s.current() ? report : priceStash(s, found.frame, found.otherwise)
    }
    case 'exchange':
      return priceExchange(s, found.frame, found.tiles)
    case 'souls':
      return priceSouls(s, found.frame, found.souls)
    case 'covered': {
      const report = await priceCovered(s, found.frame, found.covered)
      if (report || !s.current()) return report
      if (found.otherwise) return priceStash(s, found.frame, found.otherwise)
      s.warn(NOTHING_OPEN(s.cfg.inventory))
      return { log: ['no window found: a tooltip, but not of an item in the Well of Souls'], frame: found.frame, areas: [wholeFrame(found.frame.img)] }
    }
    case 'stash':
      return priceStash(s, found.frame, found.panels)
    case null:
      s.warn(NOTHING_OPEN(s.cfg.inventory))
      return { log: ['no window found', ...(found.note ? [found.note] : [])], frame: found.frame, areas: [wholeFrame(found.frame.img)] }
  }
}

export function mountOverlay(ctx: ScalpelPluginContext, container: HTMLElement): () => void {
  const layer = el('position:absolute;inset:0;pointer-events:none')
  container.appendChild(layer)
  const status = mountStatus(container)
  const shift = new ShiftMemory(ctx.storage)
  let run = 0

  const clear = () => {
    layer.replaceChildren()
    ctx.setInteractiveRegion(null)
  }

  const warn = (text: string) => {
    layer.append(el(`position:absolute;left:4%;top:12%;max-width:420px;color:${COLOR.warn};${TOAST}`, text))
  }

  const showSvg = (markup: string, scale: number) => {
    clear()
    layer.innerHTML = markup
    const svg = layer.querySelector('svg')!
    svg.setAttribute('width', String(svg.viewBox.baseVal.width / scale))
    svg.setAttribute('height', String(svg.viewBox.baseVal.height / scale))
    svg.style.cssText = 'position:absolute;left:0;top:0'
    return svg
  }

  const refresh = async (id: number) => {
    clear() // nothing of ours in the capture
    if (ctx.getPoeVersion() !== 2) {
      warn('Stash Ninja prices Path of Exile 2 only')
      return
    }
    const current = () => id === run
    const prices = getPrices(ctx)
    // Awaited by the readers; an error before that is not an unhandled one.
    prices.catch(() => undefined)
    status.show('Looking for an open window…')
    await painted()
    const cfg = await loadConfig(ctx)
    const start = performance.now()
    const capture = openCapture(ctx, current)
    try {
      const found = await findWindow(capture, stashIcons(), cfg.inventory, await shift.get())
      if (!current()) return // the overlay was closed
      if (!found) {
        warn('Stash Ninja: no picture of the game. Click into the game and press the hotkey again.')
        return
      }
      const looking = performance.now() - start
      const busy = async (text: string) => {
        if (current()) status.show(text)
        await painted()
      }
      const report = await price({ ctx, cfg, capture, shift, layer, prices, current, clear, showSvg, busy, warn }, found)
      if (!report) {
        if (!current()) return
        clear()
        warn('Stash Ninja: the window could not be read. Press the hotkey again.')
        return
      }
      if (current()) status.hide()
      const { width, height } = report.frame.img
      const log = [`${found.window ?? 'nothing'} in ${width}x${height}, found in ${ms(looking)}, shown after ${ms(performance.now() - start)}`, await gameSettingsLine(ctx), ...report.log]
      ctx.log(`stash ninja: ${log.join('\n')}`)
      await saveReading(ctx, log, report.frame.img, report.areas).catch((e) => ctx.log('stash ninja: reading not saved', e))
    } finally {
      capture.close()
      if (current()) status.hide()
    }
  }

  const start = () => {
    const id = ++run
    void refresh(id).catch((e) => {
      ctx.log('stash ninja: failed', e)
      if (id !== run) return
      status.hide()
      clear()
      warn('Stash Ninja: something went wrong (see the Scalpel log)')
    })
  }

  start()
  const off = ctx.onOverlayVisibility((visible) => {
    if (visible) start()
    else {
      run++
      status.hide()
      clear()
    }
  })
  return () => {
    run++
    off()
    clear()
    layer.remove()
    status.remove()
  }
}
