import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search, X } from 'lucide-react'

export interface SelectOption {
  value: string
  label: string
  meta?: string
}

interface CustomSelectProps {
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  placeholder?: string
  searchable?: boolean
  searchPlaceholder?: string
  className?: string
}

export function CustomSelect({
  value,
  options,
  onChange,
  placeholder = '请选择',
  searchable = false,
  searchPlaceholder = '搜索选项...',
  className = '',
}: CustomSelectProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const selected = options.find((o) => o.value === value)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter(
      (o) => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q) || (o.meta && o.meta.toLowerCase().includes(q)),
    )
  }, [options, query])

  useEffect(() => {
    if (!open) return
    setQuery('')
    if (searchable) setTimeout(() => inputRef.current?.focus(), 20)

    const onClickOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onClickOutside)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onClickOutside)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, searchable])

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="fin-input w-full h-8 px-2.5 rounded-lg text-xs flex items-center justify-between gap-2 cursor-pointer text-left"
        style={
          open
            ? {
                borderColor: 'var(--accent)',
                boxShadow: '0 0 0 3px var(--accent-soft)',
                backgroundColor: 'var(--bg-surface)',
              }
            : undefined
        }
      >
        <span className="truncate" style={{ color: selected ? 'var(--text-primary)' : 'var(--text-muted)' }}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${open ? 'rotate-180 text-blue-400' : ''}`}
          style={{ color: open ? 'var(--accent)' : 'var(--text-muted)' }}
        />
      </button>

      {open && (
        <div
          className="fin-pop absolute left-0 right-0 mt-1.5 z-50 rounded-xl border overflow-hidden backdrop-blur-xl min-w-[180px]"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-surface) 96%, transparent)',
            borderColor: 'var(--border-strong)',
            boxShadow: 'var(--dropdown-shadow)',
          }}
        >
          {searchable && (
            <div className="p-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <div
                className="flex items-center gap-1.5 px-2 h-7 rounded-lg border text-xs"
                style={{ backgroundColor: 'var(--bg-control)', borderColor: 'var(--border-subtle)' }}
              >
                <Search className="w-3 h-3 shrink-0" style={{ color: 'var(--text-muted)' }} />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="flex-1 bg-transparent outline-none text-xs min-w-0"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="fin-icon-btn p-0.5"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="max-h-60 overflow-y-auto p-1.5 space-y-0.5">
            {filtered.map((opt) => {
              const isSelected = opt.value === value
              return (
                <button
                  key={opt.value || '__empty__'}
                  type="button"
                  onClick={() => {
                    onChange(opt.value)
                    setOpen(false)
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left cursor-pointer transition-colors"
                  style={{
                    backgroundColor: isSelected ? 'var(--accent-soft)' : 'transparent',
                    color: isSelected ? 'var(--accent)' : 'var(--text-secondary)',
                    fontWeight: isSelected ? 600 : 400,
                  }}
                  onMouseEnter={(e) => {
                    if (!isSelected) {
                      e.currentTarget.style.backgroundColor = 'var(--bg-hover)'
                      e.currentTarget.style.color = 'var(--text-primary)'
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isSelected) {
                      e.currentTarget.style.backgroundColor = 'transparent'
                      e.currentTarget.style.color = 'var(--text-secondary)'
                    }
                  }}
                >
                  <span className="truncate">{opt.label}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {opt.meta && (
                      <span className="text-[10px] font-mono-num opacity-65">{opt.meta}</span>
                    )}
                    {isSelected && <Check className="w-3.5 h-3.5 text-blue-400" />}
                  </div>
                </button>
              )
            })}
            {filtered.length === 0 && (
              <div className="py-5 text-center text-[11px]" style={{ color: 'var(--text-muted)' }}>
                无匹配选项
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
