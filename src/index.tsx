import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { createRoot } from 'react-dom/client'
import { mountOverlay } from './overlay'
import { Panel } from './Panel'

/** A stash grid with a coin, drawn in lines to fill the 16 px toolbar slot like
 *  Scalpel's own icons (icon.svg, the solid banner, is for the plugin lists). */
export const ICON =
  '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round">' +
  '<path d="M6 6h22v22H6zM6 17h22M17 6v22"/><circle cx="33" cy="33" r="10"/><path d="M33 28v10M30 30.5h4.5a2.5 2.5 0 0 1 0 5H30"/></svg>'

export default function activate(ctx: ScalpelPluginContext): void {
  ctx.registerTab({
    label: 'Stash Ninja',
    icon: ICON,
    render: (container) => {
      container.style.cssText = 'height:100%;min-height:0;overflow:hidden;color:var(--text, #e8e6e3);font-size:12px'
      const root = createRoot(container)
      root.render(<Panel ctx={ctx} />)
      return () => root.unmount()
    },
  })

  // Esc closes the stash in game, so it closes the prices too.
  ctx.registerOverlay(
    {
      title: 'Stash Ninja',
      icon: ICON,
      hotkeyLabel: 'Toggle Stash Ninja',
      mode: 'annotation',
      dismissOnEscape: true,
    },
    (container) => mountOverlay(ctx, container),
  )
}
