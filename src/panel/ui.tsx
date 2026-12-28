/** Building blocks of the plugin's tab, where the SDK has none: laid out like
 *  Scalpel's own settings, with its classes and design tokens. */

import { ErrorBanner } from '@scalpelpoe/plugin-sdk'
import type { CSSProperties, ReactNode } from 'react'

/** A font size that follows the text size picked in Scalpel. */
export const px = (size: number) => `calc(${size}px * var(--font-scale, 1))`

export const text: CSSProperties = { color: 'var(--text-dim)', fontSize: px(11), lineHeight: 1.5 }

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="settings-section-title">{title}</div>
        {action}
      </div>
      {children}
    </div>
  )
}

/** Scalpel's banner, in the flow of the tab; nothing without a message. */
export function Banner({ message, tone }: { message: string | null; tone: 'error' | 'warn' }) {
  if (!message) return null
  return (
    <div style={{ borderRadius: 4, overflow: 'hidden' }}>
      <ErrorBanner inline message={message} tone={tone} />
    </div>
  )
}
