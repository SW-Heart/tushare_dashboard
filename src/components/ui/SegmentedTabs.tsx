import type { ReactNode } from 'react'

export interface TabOption<T extends string> {
  id: T
  label: string
  icon?: ReactNode
  badge?: string | number
}

interface SegmentedTabsProps<T extends string> {
  options: Array<TabOption<T>>
  value: T
  onChange: (value: T) => void
  size?: 'xs' | 'sm' | 'md'
  fullWidth?: boolean
  accentActive?: boolean
  className?: string
}

export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  size = 'sm',
  fullWidth = false,
  accentActive = false,
  className = '',
}: SegmentedTabsProps<T>) {
  const padClass =
    size === 'xs'
      ? 'px-2 py-1 text-[11px]'
      : size === 'md'
        ? 'px-3 py-1.5 text-xs'
        : 'px-2.5 py-1 text-xs'

  return (
    <div
      className={`inline-flex items-center gap-0.5 p-0.5 rounded-xl border select-none ${fullWidth ? 'w-full' : ''} ${className}`}
      style={{
        backgroundColor: 'var(--bg-control)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {options.map((opt) => {
        const active = opt.id === value
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`relative inline-flex items-center justify-center gap-1.5 rounded-[9px] font-medium whitespace-nowrap transition-all duration-150 cursor-pointer active:scale-[0.98] ${padClass} ${fullWidth ? 'flex-1' : ''}`}
            style={
              active
                ? {
                    backgroundColor: 'var(--bg-surface)',
                    color: accentActive ? 'var(--accent)' : 'var(--text-primary)',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.22), inset 0 1px 0 rgba(255,255,255,0.06)',
                    border: '1px solid var(--border-subtle)',
                  }
                : {
                    backgroundColor: 'transparent',
                    color: 'var(--text-muted)',
                    border: '1px solid transparent',
                  }
            }
            onMouseEnter={(e) => {
              if (!active) {
                e.currentTarget.style.color = 'var(--text-primary)'
                e.currentTarget.style.backgroundColor = 'var(--bg-hover)'
              }
            }}
            onMouseLeave={(e) => {
              if (!active) {
                e.currentTarget.style.color = 'var(--text-muted)'
                e.currentTarget.style.backgroundColor = 'transparent'
              }
            }}
          >
            {opt.icon}
            <span>{opt.label}</span>
            {opt.badge != null && (
              <span
                className="text-[10px] font-mono-num px-1.5 py-0.2 rounded-full"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                  color: active ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                {opt.badge}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
