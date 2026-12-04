import { useState } from 'react'
import { Plus, Star, Trash2 } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import type { MarketType } from '../types/finance'
import { SegmentedTabs } from './ui/SegmentedTabs'

interface WatchlistSidebarProps {
  onOpenSearch: () => void
}

const MARKET_SHORT: Record<MarketType, { text: string; color: string }> = {
  cn: { text: 'A', color: '#3b82f6' },
  etf: { text: 'ETF', color: '#06b6d4' },
  index: { text: '指', color: '#6366f1' },
  hk: { text: '港', color: '#8b5cf6' },
  us: { text: '美', color: '#ec4899' },
  crypto: { text: '币', color: '#f59e0b' },
}

type FilterKey = 'all' | 'cn' | 'global'

const FILTER_OPTIONS = [
  { id: 'all' as FilterKey, label: '全部' },
  { id: 'cn' as FilterKey, label: 'A股' },
  { id: 'global' as FilterKey, label: '港美/加密' },
]

export function WatchlistSidebar({ onOpenSearch }: WatchlistSidebarProps) {
  const { watchlist, selectedSymbol, selectSymbol, toggleWatchlist } = useAppStore()
  const [filter, setFilter] = useState<FilterKey>('all')

  const filtered = watchlist.filter((s) => {
    if (filter === 'all') return true
    if (filter === 'cn') return s.market === 'cn' || s.market === 'etf' || s.market === 'index'
    return s.market === 'hk' || s.market === 'us' || s.market === 'crypto'
  })

  return (
    <aside
      className="hidden lg:flex flex-col w-60 shrink-0 border-r h-[calc(100vh-3.5rem)] sticky top-14 select-none"
      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
    >
      <div
        className="flex items-center justify-between px-3.5 py-2.5 border-b"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
          <Star className="w-3.5 h-3.5 text-amber-400" fill="#fbbf24" />
          <span>自选观察池</span>
          <span className="font-mono-num text-[11px] opacity-60">({watchlist.length})</span>
        </div>
        <button
          type="button"
          onClick={onOpenSearch}
          title="添加自选标的"
          className="fin-icon-btn w-6 h-6"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 统一 SegmentedTabs 市场筛选 */}
      <div className="px-2.5 pt-2.5 pb-1.5">
        <SegmentedTabs
          options={FILTER_OPTIONS}
          value={filter}
          onChange={setFilter}
          size="xs"
          fullWidth
        />
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-1 space-y-1">
        {filtered.map((sym) => {
          const active = sym.ts_code === selectedSymbol.ts_code
          const badge = MARKET_SHORT[sym.market] || MARKET_SHORT.cn
          return (
            <div
              key={sym.ts_code}
              onClick={() => selectSymbol(sym)}
              className="group relative flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer transition-all duration-150"
              style={{
                backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                border: active ? '1px solid color-mix(in srgb, var(--accent) 38%, transparent)' : '1px solid transparent',
              }}
              onMouseEnter={(e) => {
                if (!active) {
                  e.currentTarget.style.backgroundColor = 'var(--bg-hover)'
                  e.currentTarget.style.borderColor = 'var(--border-subtle)'
                }
              }}
              onMouseLeave={(e) => {
                if (!active) {
                  e.currentTarget.style.backgroundColor = 'transparent'
                  e.currentTarget.style.borderColor = 'transparent'
                }
              }}
            >
              {active && (
                <span
                  className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r-full"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className="px-1.5 py-0.2 rounded text-[9.5px] font-bold leading-tight"
                    style={{ backgroundColor: `${badge.color}20`, color: badge.color }}
                  >
                    {badge.text}
                  </span>
                  <span
                    className="text-xs font-semibold truncate transition-colors"
                    style={{ color: active ? 'var(--text-primary)' : undefined }}
                  >
                    {sym.name}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  <span className="font-mono-num">{sym.ts_code}</span>
                  {sym.industry && <span className="truncate opacity-70">· {sym.industry}</span>}
                </div>
              </div>
              {watchlist.length > 1 && (
                <button
                  type="button"
                  title="移除自选"
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleWatchlist(sym)
                  }}
                  className="fin-icon-btn opacity-0 group-hover:opacity-100 p-1 hover:!text-rose-400"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          )
        })}
      </div>
    </aside>
  )
}
