import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { createRoot } from 'react-dom/client'
import { bindDefaultHotkey } from './core/hotkey'
import { mountOverlay } from './overlay'
import { Panel } from './panel/Panel'
import { loadConfig } from './settings'

/** A chest, in thick lines across the whole 16 px toolbar slot like Scalpel's
 *  own icons (icon.svg, the same chest in gold, is for the plugin lists). */
export const ICON =
  '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round">' +
  '<path d="M3 20V14a8 8 0 0 1 8-8h26a8 8 0 0 1 8 8v6zM3 20h42v22H3z"/>' +
  '<path d="M19 16h10v12H19z" fill="currentColor" stroke-width="3"/></svg>'

export default async function activate(ctx: ScalpelPluginContext): Promise<void> {
  const { dismissOnClick } = await loadConfig(ctx)

  ctx.registerTab({
    label: 'Stash Ninja',
    icon: ICON,
    render: (container) => {
      container.style.cssText = 'height:100%;min-height:0;overflow:hidden;color:var(--text, #e8e6e3);font-size:12px'
      const root = createRoot(container)
      root.render(<Panel ctx={ctx} clickDismiss={dismissOnClick} />)
      return () => root.unmount()
    },
  })

  // Esc closes the priced windows in game, so it closes the prices too.
  ctx.registerOverlay(
    {
      title: 'Stash Ninja',
      icon: ICON,
      hotkeyLabel: 'Toggle Stash Ninja',
      mode: 'annotation',
      dismissOnEscape: true,
      dismissOnGameClick: dismissOnClick,
    },
    (container) => mountOverlay(ctx, container),
  )

  await bindDefaultHotkey(ctx).catch((e) => ctx.log('stash ninja: default hotkey not bound', e))
}
