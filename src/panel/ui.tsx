/** Building blocks of the plugin's tab. */

import type { CSSProperties, ReactNode } from 'react'

export const dim = 'var(--text-dim, #9aa0a8)'
export const text: CSSProperties = { color: dim, lineHeight: 1.5 }

export function Card({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div style={{ background: 'var(--bg-card, #15181e)', border: '1px solid var(--border, #2a2f38)', borderRadius: 6, padding: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
        <span style={{ fontWeight: 600 }}>{title}</span>
        {action}
      </div>
      {children}
    </div>
  )
}

export function LinkButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{ background: 'transparent', color: 'var(--accent, #c8a060)', border: 'none', cursor: 'pointer', padding: 0 }}
    >
      {children}
    </button>
  )
}

export function Check({ checked, onChange, title, note }: { checked: boolean; onChange: (v: boolean) => void; title: string; note: ReactNode }) {
  return (
    <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer' }}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ marginTop: 3 }} />
      <span>
        <span style={{ display: 'block' }}>{title}</span>
        <span style={{ display: 'block', color: dim, fontSize: 11 }}>{note}</span>
      </span>
    </label>
  )
}
