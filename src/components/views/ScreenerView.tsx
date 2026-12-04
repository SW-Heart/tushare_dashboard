import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  Code2,
  Copy,
  Download,
  Filter,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Star,
} from 'lucide-react'
import { formatPct, formatPrice, formatShortDate } from '../../lib/format'
import {
  applyScreenerFilters,
  DEFAULT_FILTERS,
  exportScreenerCsv,
  fetchMarketScreenerSnapshot,
  generateScreenerPythonCode,
  SCREENER_PRESETS,
  type ScreenerFilters,
  type ScreenerRow,
} from '../../lib/screenerService'
import { useAppStore } from '../../store/useAppStore'
import { CustomSelect } from '../ui/CustomSelect'
import { TableSkeleton, ToggleSwitch, TopProgressBar } from '../ui/LoadingStates'

type SortKey = 'pct_chg' | 'total_mv' | 'pe_ttm' | 'dv_ttm' | 'turnover_rate' | 'volume_ratio' | 'rsi_6' | 'kdj_j'

const SIGNAL_TAGS = ['', '多头排列', 'MACD多头', '布林突破', 'RSI超卖', 'KDJ超卖', '低9结构', '高9结构']

export function ScreenerView() {
  const { demoMode, keyInfo, apiKey, watchlist, toggleWatchlist, selectSymbol } = useAppStore()
  const [filters, setFilters] = useState<ScreenerFilters>(DEFAULT_FILTERS)
  const [sortKey, setSortKey] = useState<SortKey>('pct_chg')
  const [sortAsc, setSortAsc] = useState(false)
  const [showAdvanced, setShowAdvanced] = useState(true)
  const [showPyModal, setShowPyModal] = useState(false)
  const [copied, setCopied] = useState(false)

  const scopeSignature = `${demoMode}-${keyInfo?.ok}-${keyInfo?.scopes?.join(',')}`

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['market_screener_snapshot', scopeSignature],
    queryFn: fetchMarketScreenerSnapshot,
    staleTime: 30 * 60_000,
  })

  const allRows = data?.rows ?? []
  const tradeDate = data?.tradeDate ?? ''
  const isDemo = data?.isDemo ?? demoMode

  const industryOptions = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of allRows) {
      if (r.industry && r.industry !== '其他') {
        counts.set(r.industry, (counts.get(r.industry) ?? 0) + 1)
      }
    }
    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))
    return [
      { value: '', label: '全部行业', meta: String(allRows.length) },
      ...sorted.map(([ind, count]) => ({ value: ind, label: ind, meta: String(count) })),
    ]
  }, [allRows])

  const filteredRows = useMemo(() => {
    const list = applyScreenerFilters(allRows, filters)
    return [...list].sort((a, b) => {
      const av = a[sortKey] ?? (sortAsc ? Infinity : -Infinity)
      const bv = b[sortKey] ?? (sortAsc ? Infinity : -Infinity)
      return sortAsc ? Number(av) - Number(bv) : Number(bv) - Number(av)
    })
  }, [allRows, filters, sortKey, sortAsc])

  const handleApplyPreset = (presetId: string) => {
    const preset = SCREENER_PRESETS.find((p) => p.id === presetId)
    if (!preset) return
    setFilters({
      ...DEFAULT_FILTERS,
      excludeST: filters.excludeST,
      ...preset.filters,
      presetId,
    })
  }

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc)
    else {
      setSortKey(key)
      setSortAsc(key === 'pe_ttm' || key === 'rsi_6' || key === 'kdj_j')
    }
  }

  const setNumFilter = (key: keyof ScreenerFilters, raw: string) => {
    const v = raw.trim()
    setFilters((prev) => ({
      ...prev,
      presetId: 'custom',
      [key]: v === '' ? undefined : Number(v),
    }))
  }

  const pyCode = useMemo(() => generateScreenerPythonCode(filters, tradeDate, apiKey), [filters, tradeDate, apiKey])

  const handleCopyPy = async () => {
    try {
      await navigator.clipboard.writeText(pyCode)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore
    }
  }

  const SortTh = ({ k, label }: { k: SortKey; label: string }) => {
    const active = sortKey === k
    return (
      <th
        onClick={() => handleSort(k)}
        className="py-2.5 px-2 font-medium text-right cursor-pointer select-none transition-colors whitespace-nowrap"
        style={{ color: active ? 'var(--text-primary)' : 'var(--text-muted)' }}
      >
        <span className="inline-flex items-center gap-0.5 hover:text-[var(--text-primary)]">
          {label}
          {active && (sortAsc ? <ArrowUp className="w-3 h-3 text-blue-400" /> : <ArrowDown className="w-3 h-3 text-blue-400" />)}
        </span>
      </th>
    )
  }

  return (
    <div className="space-y-4">
      {/* 1. 顶部策略预设卡 + 操作栏 */}
      <section className="fin-card rounded-2xl p-4 md:p-5 space-y-4">
        <TopProgressBar active={isFetching} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-blue-500/15 text-blue-400">
              <Filter className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight">全市场技术指标 & 形态选股器</h1>
                {isDemo && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-400 border border-amber-500/20">
                    演示样本 ({allRows.length}只)
                  </span>
                )}
                {!isDemo && allRows.length > 0 && (
                  <span className="text-[10.5px] font-mono-num px-2 py-0.5 rounded bg-emerald-500/12 text-emerald-400 border border-emerald-500/25">
                    全市场 {allRows.length.toLocaleString()} 只 · 快照日 {formatShortDate(tradeDate)}
                  </span>
                )}
              </div>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                基于 stk_factor_pro 专业技术面因子库一次性拉取并本地缓存，切换任意策略条件 0 额外 API 消耗
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="fin-btn px-2.5 py-1.5 rounded-lg text-xs font-medium"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{showAdvanced ? '收起条件' : '展开条件'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPyModal(!showPyModal)}
              className={showPyModal ? 'fin-chip fin-chip-active px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5' : 'fin-btn px-2.5 py-1.5 rounded-lg text-xs font-medium'}
            >
              <Code2 className="w-3.5 h-3.5 text-blue-400" />
              <span>Python 选股代码</span>
            </button>
            <button
              type="button"
              disabled={filteredRows.length === 0}
              onClick={() => exportScreenerCsv(filteredRows, tradeDate)}
              className="fin-btn-primary px-3 py-1.5 rounded-lg text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5" />
              <span>导出 CSV ({filteredRows.length})</span>
            </button>
            <button
              type="button"
              onClick={() => refetch()}
              title="重新拉取全市场最新快照"
              className="fin-btn p-1.5 rounded-lg"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-blue-400' : ''}`} />
            </button>
          </div>
        </div>

        {/* 7 个一键热门选股模板 */}
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-7 gap-2.5">
          {SCREENER_PRESETS.map((p) => {
            const active = filters.presetId === p.id
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => handleApplyPreset(p.id)}
                title={p.desc}
                className={`text-left p-2.5 rounded-xl flex flex-col justify-between cursor-pointer active:scale-[0.985] ${active ? 'border transition-all' : 'fin-interactive-card'}`}
                style={
                  active
                    ? {
                        backgroundColor: 'var(--accent-soft)',
                        borderColor: 'color-mix(in srgb, var(--accent) 55%, transparent)',
                        boxShadow: '0 4px 14px rgba(59, 130, 246, 0.14)',
                      }
                    : undefined
                }
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold truncate" style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}>
                    {p.name}
                  </span>
                  <span
                    className="text-[9.5px] px-1.5 py-0.2 rounded font-medium shrink-0"
                    style={{
                      backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                      color: active ? '#ffffff' : 'var(--text-muted)',
                    }}
                  >
                    {p.badge}
                  </span>
                </div>
                <p className="text-[10.5px] line-clamp-2 mt-1 leading-snug" style={{ color: 'var(--text-muted)' }}>
                  {p.desc}
                </p>
              </button>
            )
          })}
        </div>

        {/* 自由组合筛选条件面板 */}
        {showAdvanced && (
          <div className="fin-pill p-3.5 rounded-xl space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium mr-1" style={{ color: 'var(--text-muted)' }}>
                  技术形态:
                </span>
                {SIGNAL_TAGS.map((tag) => {
                  const active = filters.signalTag === tag
                  return (
                    <button
                      key={tag || 'any'}
                      type="button"
                      onClick={() => setFilters((prev) => ({ ...prev, presetId: 'custom', signalTag: tag }))}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${active ? 'fin-chip fin-chip-active' : 'fin-chip'}`}
                    >
                      {tag || '不限'}
                    </button>
                  )
                })}
              </div>

              <div className="flex items-center gap-3.5">
                <ToggleSwitch
                  checked={filters.excludeST}
                  onChange={(checked) => setFilters((prev) => ({ ...prev, excludeST: checked }))}
                  label="排除 ST / 退市"
                />
                <button
                  type="button"
                  onClick={() => setFilters(DEFAULT_FILTERS)}
                  className="fin-btn px-2 py-1 rounded-md text-[11px]"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>重置条件</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 pt-2.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              {/* 定制金融风格可搜索下拉框，彻底替换原生 <select> */}
              <div className="flex flex-col gap-1">
                <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                  所属行业
                </span>
                <CustomSelect
                  value={filters.industry}
                  options={industryOptions}
                  onChange={(v) => setFilters((prev) => ({ ...prev, presetId: 'custom', industry: v }))}
                  placeholder="全部行业"
                  searchable
                  searchPlaceholder="搜索行业名称..."
                />
              </div>

              {[
                { key: 'minPctChg' as const, label: '涨幅 ≥ (%)', placeholder: '如 0' },
                { key: 'maxRsi6' as const, label: 'RSI(6) ≤', placeholder: '如 30' },
                { key: 'maxKdjJ' as const, label: 'KDJ-J ≤', placeholder: '如 20' },
                { key: 'maxPe' as const, label: 'PE(TTM) ≤', placeholder: '如 25' },
                { key: 'maxPb' as const, label: 'PB ≤', placeholder: '如 3' },
                { key: 'minDv' as const, label: '股息率 ≥ (%)', placeholder: '如 3' },
                { key: 'minMv' as const, label: '市值 ≥ (亿)', placeholder: '如 100' },
              ].map((inp) => (
                <label key={inp.key} className="flex flex-col gap-1">
                  <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                    {inp.label}
                  </span>
                  <input
                    type="number"
                    value={filters[inp.key] ?? ''}
                    onChange={(e) => setNumFilter(inp.key, e.target.value)}
                    placeholder={inp.placeholder}
                    className="fin-input h-8 px-2.5 rounded-lg font-mono-num text-xs"
                  />
                </label>
              ))}
            </div>
          </div>
        )}

        {/* 等价 Python 选股代码折叠区 */}
        {showPyModal && (
          <div className="fin-pop space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">等价 Python 全市场选股脚本（随上方条件实时同步）</span>
              <button
                type="button"
                onClick={handleCopyPy}
                className="fin-btn-primary px-2.5 py-1 rounded-lg text-xs font-medium"
                style={copied ? { backgroundColor: '#10b981' } : undefined}
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? '已复制脚本' : '复制脚本'}</span>
              </button>
            </div>
            <pre
              className="p-3.5 rounded-xl border text-xs font-mono overflow-x-auto max-h-64 leading-relaxed"
              style={{ backgroundColor: 'var(--bg-control)', borderColor: 'var(--border-subtle)' }}
            >
              {pyCode}
            </pre>
          </div>
        )}
      </section>

      {/* 2. 筛选结果表格 */}
      <section className="fin-card rounded-2xl p-4 md:p-5 overflow-hidden">
        <TopProgressBar active={isFetching && !isLoading} />
        <div className="flex items-center justify-between mb-3">
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            共命中 <strong className="font-mono-num text-sm text-[var(--text-primary)]">{filteredRows.length.toLocaleString()}</strong> 只标的
            {filteredRows.length > 100 && <span className="ml-2 opacity-70">（表格展示前 100 条，完整结果请点击上方导出 CSV）</span>}
          </div>
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            点击任意行直达个股 K 线与策略回测
          </span>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
              <span className="w-2 h-2 rounded-full bg-blue-500 animate-ping" />
              <span>正在拉取全市场最新交易日 261 项技术面因子快照（首次约 1~3 秒，随后本地缓存 30 分钟）...</span>
            </div>
            <TableSkeleton rows={10} cols={9} />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                  <th className="py-2.5 pr-2 font-medium w-8">自选</th>
                  <th className="py-2.5 pr-3 font-medium">标的</th>
                  <th className="py-2.5 px-2 font-medium">行业</th>
                  <th className="py-2.5 px-2 font-medium text-right">收盘价</th>
                  <SortTh k="pct_chg" label="涨跌幅" />
                  <SortTh k="rsi_6" label="RSI(6)" />
                  <SortTh k="kdj_j" label="KDJ-J" />
                  <SortTh k="volume_ratio" label="量比" />
                  <SortTh k="turnover_rate" label="换手%" />
                  <SortTh k="pe_ttm" label="PE(TTM)" />
                  <SortTh k="dv_ttm" label="股息%" />
                  <SortTh k="total_mv" label="总市值" />
                  <th className="py-2.5 pl-3 font-medium">触发形态</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.slice(0, 100).map((row: ScreenerRow) => {
                  const up = row.pct_chg >= 0
                  const isStar = watchlist.some((w) => w.ts_code === row.ts_code)
                  return (
                    <tr
                      key={row.ts_code}
                      onClick={() =>
                        selectSymbol({
                          ts_code: row.ts_code,
                          name: row.name,
                          market: 'cn',
                          industry: row.industry,
                        })
                      }
                      className="fin-table-row cursor-pointer"
                    >
                      <td className="py-2.5 pr-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            toggleWatchlist({ ts_code: row.ts_code, name: row.name, market: 'cn', industry: row.industry })
                          }}
                          className="fin-icon-btn p-1"
                        >
                          <Star
                            className="w-3.5 h-3.5"
                            fill={isStar ? '#f59e0b' : 'none'}
                            style={{ color: isStar ? '#f59e0b' : 'var(--text-muted)' }}
                          />
                        </button>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 font-medium">
                          <span className="fin-row-title transition-colors">{row.name}</span>
                          <span className="font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {row.ts_code}
                          </span>
                          <ArrowUpRight className="w-3 h-3 opacity-35 fin-row-arrow" />
                        </div>
                      </td>
                      <td className="py-2.5 px-2 whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                        {row.industry}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num font-semibold">{formatPrice(row.close)}</td>
                      <td className="py-2.5 px-2 text-right font-mono-num">
                        <span className={`px-1.5 py-0.5 rounded font-semibold ${up ? 'text-up bg-up-soft' : 'text-down bg-down-soft'}`}>
                          {formatPct(row.pct_chg)}
                        </span>
                      </td>
                      <td
                        className={`py-2.5 px-2 text-right font-mono-num ${row.rsi_6 != null && row.rsi_6 < 30 ? 'text-down font-semibold' : row.rsi_6 != null && row.rsi_6 > 75 ? 'text-up font-semibold' : ''}`}
                      >
                        {row.rsi_6 != null ? row.rsi_6.toFixed(1) : '—'}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num">{row.kdj_j != null ? row.kdj_j.toFixed(1) : '—'}</td>
                      <td className="py-2.5 px-2 text-right font-mono-num">{row.volume_ratio.toFixed(2)}</td>
                      <td className="py-2.5 px-2 text-right font-mono-num">{row.turnover_rate.toFixed(2)}%</td>
                      <td className="py-2.5 px-2 text-right font-mono-num">{row.pe_ttm != null ? row.pe_ttm.toFixed(1) : '—'}</td>
                      <td className="py-2.5 px-2 text-right font-mono-num">{row.dv_ttm != null ? `${row.dv_ttm.toFixed(2)}%` : '—'}</td>
                      <td className="py-2.5 px-2 text-right font-mono-num">{row.total_mv.toFixed(0)}亿</td>
                      <td className="py-2.5 pl-3">
                        <div className="flex flex-wrap gap-1">
                          {row.signals.slice(0, 3).map((sig) => (
                            <span
                              key={sig}
                              className="px-1.5 py-0.5 rounded text-[10px] font-medium whitespace-nowrap"
                              style={{
                                backgroundColor:
                                  sig === '低9结构' || sig === 'RSI超卖' || sig === 'KDJ超卖'
                                    ? 'rgba(16, 185, 129, 0.14)'
                                    : sig === '高9结构'
                                      ? 'rgba(244, 63, 94, 0.14)'
                                      : 'var(--accent-soft)',
                                color:
                                  sig === '低9结构' || sig === 'RSI超卖' || sig === 'KDJ超卖'
                                    ? '#10b981'
                                    : sig === '高9结构'
                                      ? '#fb7185'
                                      : 'var(--accent)',
                              }}
                            >
                              {sig}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )
                })}
                {filteredRows.length === 0 && (
                  <tr>
                    <td colSpan={13} className="py-12 text-center" style={{ color: 'var(--text-muted)' }}>
                      当前组合条件未命中标的，请适当放宽筛选阈值或切换策略模板
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
