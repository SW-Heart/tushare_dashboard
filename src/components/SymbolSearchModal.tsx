import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CornerDownLeft, Search, Star, X } from 'lucide-react'
import { fetchStockCatalog } from '../lib/dataService'
import { DEFAULT_WATCHLIST, useAppStore } from '../store/useAppStore'
import type { MarketType, SymbolItem } from '../types/finance'

interface SymbolSearchModalProps {
  open: boolean
  onClose: () => void
}

const MARKET_BADGE: Record<MarketType, { label: string; color: string }> = {
  cn: { label: 'A股', color: '#3b82f6' },
  etf: { label: 'ETF', color: '#06b6d4' },
  index: { label: '指数', color: '#6366f1' },
  hk: { label: '港股', color: '#8b5cf6' },
  us: { label: '美股', color: '#ec4899' },
  crypto: { label: '加密', color: '#f59e0b' },
}

function inferMarket(code: string): MarketType {
  const up = code.trim().toUpperCase()
  if (up.endsWith('.SH') || up.endsWith('.SZ') || up.endsWith('.BJ')) return 'cn'
  if (up.endsWith('.HK')) return 'hk'
  if (up.includes('-USDT') || up.includes('-USDC')) return 'crypto'
  if (/^\d{6}$/.test(up)) return 'cn'
  return 'us'
}

function normalizeCode(code: string): string {
  const up = code.trim().toUpperCase()
  if (/^6\d{5}$/.test(up)) return `${up}.SH`
  if (/^[03]\d{5}$/.test(up)) return `${up}.SZ`
  if (/^[48]\d{5}$/.test(up)) return `${up}.BJ`
  return up
}

export function SymbolSearchModal({ open, onClose }: SymbolSearchModalProps) {
  const { selectSymbol, watchlist, toggleWatchlist, demoMode, keyInfo } = useAppStore()
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const { data: catalog = [] } = useQuery({
    queryKey: ['stock_catalog', demoMode, keyInfo?.ok],
    queryFn: fetchStockCatalog,
    staleTime: 24 * 3600 * 1000,
    enabled: open,
  })

  useEffect(() => {
    if (open) {
      setQuery('')
      setTimeout(() => inputRef.current?.focus(), 30)
    }
  }, [open])

  const mergedPool = useMemo(() => {
    const map = new Map<string, SymbolItem>()
    for (const s of DEFAULT_WATCHLIST) map.set(s.ts_code, s)
    for (const s of watchlist) map.set(s.ts_code, s)
    for (const s of catalog) {
      if (!map.has(s.ts_code)) map.set(s.ts_code, s)
    }
    return Array.from(map.values())
  }, [catalog, watchlist])

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return mergedPool.slice(0, 12)
    return mergedPool
      .filter(
        (s) =>
          s.ts_code.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          (s.cnspell && s.cnspell.includes(q)) ||
          (s.industry && s.industry.toLowerCase().includes(q)),
      )
      .slice(0, 20)
  }, [mergedPool, query])

  if (!open) return null

  const handleDirectSubmit = () => {
    if (results.length > 0) {
      selectSymbol(results[0])
      onClose()
      return
    }
    const normalized = normalizeCode(query)
    if (!normalized) return
    selectSymbol({
      ts_code: normalized,
      name: normalized,
      market: inferMarket(normalized),
    })
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 p-4 bg-black/65 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="fin-pop fin-card w-full max-w-xl rounded-2xl overflow-hidden"
        style={{ borderColor: 'var(--border-strong)', boxShadow: 'var(--dropdown-shadow)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center gap-2.5 px-4 h-12 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleDirectSubmit()
              if (e.key === 'Escape') onClose()
            }}
            placeholder="输入股票代码、中文名或首字母，例如 600519、gzmt、NVDA、00700.HK、BTC-USDT..."
            className="flex-1 bg-transparent text-sm outline-none"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} className="cursor-pointer" style={{ color: 'var(--text-muted)' }}>
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {results.length > 0 ? (
            results.map((item) => {
              const badge = MARKET_BADGE[item.market] || MARKET_BADGE.cn
              const isStar = watchlist.some((w) => w.ts_code === item.ts_code)
              return (
                <div
                  key={item.ts_code}
                  onClick={() => {
                    selectSymbol(item)
                    onClose()
                  }}
                  className="flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0"
                      style={{ backgroundColor: `${badge.color}20`, color: badge.color }}
                    >
                      {badge.label}
                    </span>
                    <span className="font-mono-num text-xs font-semibold w-24 shrink-0">{item.ts_code}</span>
                    <span className="text-sm font-medium truncate">{item.name}</span>
                    {item.industry && (
                      <span className="text-xs truncate hidden sm:inline" style={{ color: 'var(--text-muted)' }}>
                        {item.industry}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    title={isStar ? '移出自选' : '加入自选'}
                    onClick={(e) => {
                      e.stopPropagation()
                      toggleWatchlist(item)
                    }}
                    className="p-1.5 rounded-lg cursor-pointer hover:bg-[var(--bg-elevated)]"
                  >
                    <Star
                      className="w-3.5 h-3.5"
                      fill={isStar ? '#f59e0b' : 'none'}
                      style={{ color: isStar ? '#f59e0b' : 'var(--text-muted)' }}
                    />
                  </button>
                </div>
              )
            })
          ) : (
            <button
              type="button"
              onClick={handleDirectSubmit}
              className="w-full flex items-center justify-between px-3 py-3 rounded-xl text-sm cursor-pointer hover:bg-[var(--bg-hover)]"
            >
              <span>
                直接打开代码 <strong className="font-mono">{normalizeCode(query)}</strong>
              </span>
              <CornerDownLeft className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
