import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import * as echarts from 'echarts'
import { ArrowUpRight, Code2, RefreshCw } from 'lucide-react'
import { fetchMarketOverview } from '../../lib/dataService'
import { formatAmountCN, formatPct, formatPrice } from '../../lib/format'
import { useAppStore } from '../../store/useAppStore'
import { TableSkeleton, TopProgressBar, TreemapSkeleton } from '../ui/LoadingStates'
import { SegmentedTabs } from '../ui/SegmentedTabs'

const SECTOR_TYPE_OPTIONS = [
  { id: 'industry' as const, label: '行业板块' },
  { id: 'concept' as const, label: '概念题材' },
]

export function MarketOverviewView() {
  const { theme, colorScheme, demoMode, keyInfo, selectSymbol, openCodeModal } = useAppStore()
  const [sectorType, setSectorType] = useState<'industry' | 'concept'>('industry')
  const treemapRef = useRef<HTMLDivElement>(null)

  const scopeSignature = `${demoMode}-${keyInfo?.ok}-${keyInfo?.scopes?.join(',')}`

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['market_overview', sectorType, scopeSignature],
    queryFn: () => fetchMarketOverview(sectorType),
    staleTime: 30_000,
  })

  const sectors = data?.sectors ?? []
  const mfRank = data?.moneyFlowRank ?? []
  const isDemo = data?.isDemo ?? demoMode

  const upCount = sectors.filter((s) => s.pct_chg > 0).length
  const downCount = sectors.filter((s) => s.pct_chg < 0).length
  const flatCount = sectors.length - upCount - downCount

  useEffect(() => {
    const el = treemapRef.current
    if (!el || sectors.length === 0) return
    const instance = echarts.init(el)
    const isDark = theme === 'dark'
    const upBase = colorScheme === 'cn'

    // 柔和克制的高级金融色阶（不再刺眼平涂）
    const getTileColor = (pct: number) => {
      if (pct >= 3.5) return upBase ? '#9f1239' : '#065f46'
      if (pct >= 2.0) return upBase ? '#be123c' : '#047857'
      if (pct >= 0.8) return upBase ? '#e11d48d8' : '#059669d8'
      if (pct > 0) return upBase ? '#f43f5e9e' : '#10b9819e'
      if (pct <= -2.5) return upBase ? '#065f46' : '#9f1239'
      if (pct <= -1.0) return upBase ? '#047857' : '#be123c'
      if (pct < 0) return upBase ? '#10b981a0' : '#f43f5ea0'
      return isDark ? '#253147' : '#94a3b8'
    }

    const treeData = sectors.map((s) => ({
      name: s.name,
      value: Math.max(s.amount || 1e8, 1e8),
      pct_chg: s.pct_chg,
      lead_stock: s.lead_stock,
      lead_ts_code: s.lead_ts_code,
      lead_pct_chg: s.lead_pct_chg,
      stock_count: s.stock_count,
      itemStyle: {
        color: getTileColor(s.pct_chg),
        borderColor: isDark ? '#0b0e14' : '#ffffff',
        borderWidth: 2,
        gapWidth: 2,
        borderRadius: 6,
      },
    }))

    instance.setOption({
      backgroundColor: 'transparent',
      tooltip: {
        backgroundColor: isDark ? '#151c29' : '#ffffff',
        borderColor: isDark ? 'rgba(148,163,184,0.22)' : '#e2e8f0',
        textStyle: { color: isDark ? '#f1f5f9' : '#0f172a', fontSize: 12 },
        formatter: (info: { data?: (typeof treeData)[number] }) => {
          const d = info.data
          if (!d) return ''
          return `
            <div style="font-weight:700;margin-bottom:4px;font-size:13px">${d.name} <span style="font-weight:400;opacity:0.65">(${d.stock_count}只)</span></div>
            <div style="font-family:monospace;line-height:1.7">
              涨跌幅: <b>${formatPct(d.pct_chg)}</b><br/>
              成交额: ${formatAmountCN(d.value, 'yuan')}<br/>
              领涨股: ${d.lead_stock} (${formatPct(d.lead_pct_chg)})
            </div>
          `
        },
      },
      series: [
        {
          type: 'treemap',
          roam: false,
          nodeClick: false,
          breadcrumb: { show: false },
          left: 0,
          right: 0,
          top: 0,
          bottom: 0,
          label: {
            show: true,
            formatter: (params: { data?: (typeof treeData)[number] }) => {
              const d = params.data
              if (!d) return ''
              return `{name|${d.name}}\n{pct|${formatPct(d.pct_chg)}}\n{lead|${d.lead_stock}}`
            },
            rich: {
              name: { color: '#ffffff', fontSize: 13, fontWeight: 700, lineHeight: 19 },
              pct: { color: '#ffffff', fontSize: 12, fontFamily: 'monospace', fontWeight: 600, lineHeight: 18 },
              lead: { color: 'rgba(255,255,255,0.78)', fontSize: 10.5, lineHeight: 15 },
            },
          },
          data: treeData,
        },
      ],
    })

    instance.on('click', (params) => {
      const d = params.data as (typeof treeData)[number] | null | undefined
      if (d?.lead_ts_code) {
        selectSymbol({
          ts_code: d.lead_ts_code,
          name: d.lead_stock,
          market: 'cn',
          industry: d.name,
        })
      }
    })

    const ro = new ResizeObserver(() => instance.resize())
    ro.observe(el)
    return () => {
      ro.disconnect()
      instance.dispose()
    }
  }, [sectors, theme, colorScheme, selectSymbol])

  return (
    <div className="space-y-4">
      {/* 板块热力图 */}
      <section className="fin-card rounded-2xl p-4 md:p-5 overflow-hidden">
        <TopProgressBar active={isFetching} />
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-sm font-bold tracking-tight">A股板块实时热力图</h2>
            <div className="flex items-center gap-2 text-[11px] font-mono-num">
              <span className="px-2 py-0.5 rounded-md bg-up-soft text-up font-semibold">涨 {upCount}</span>
              <span className="px-2 py-0.5 rounded-md bg-down-soft text-down font-semibold">跌 {downCount}</span>
              {flatCount > 0 && (
                <span className="px-2 py-0.5 rounded-md fin-pill" style={{ color: 'var(--text-muted)' }}>
                  平 {flatCount}
                </span>
              )}
            </div>
            {isDemo && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-400 border border-amber-500/20">
                演示数据
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <SegmentedTabs options={SECTOR_TYPE_OPTIONS} value={sectorType} onChange={setSectorType} size="xs" accentActive />
            <button type="button" onClick={() => refetch()} className="fin-btn p-1.5 rounded-lg" title="刷新板块行情">
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-blue-400' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() =>
                openCodeModal({
                  title: '板块实时行情',
                  apiName: 'realtime_sector',
                  scope: 'cnrt',
                  params: { sector_type: sectorType },
                  description: '实时获取全市场行业/概念板块涨跌幅、成交额及领涨龙头股',
                })
              }
              className="fin-btn px-2.5 py-1 rounded-lg text-xs font-medium"
            >
              <Code2 className="w-3.5 h-3.5 text-blue-400" />
              <span>API</span>
            </button>
          </div>
        </div>

        {isLoading ? <TreemapSkeleton /> : <div ref={treemapRef} className="w-full h-[400px] rounded-xl overflow-hidden" />}
      </section>

      {/* 实时主力资金流排行 */}
      <section className="fin-card rounded-2xl p-4 md:p-5 overflow-hidden">
        <TopProgressBar active={isFetching && !isLoading} />
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold tracking-tight">全市场主力资金净流入排行 Top 20</h2>
            {isDemo && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-400 border border-amber-500/20">
                演示数据
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() =>
              openCodeModal({
                title: '个股实时资金流排行',
                apiName: 'realtime_moneyflow',
                scope: 'cnrt',
                params: { limit: 20, order: 'desc' },
                description: '实时监控全市场主力资金净流入/流出前列个股',
              })
            }
            className="fin-btn px-2.5 py-1 rounded-lg text-xs font-medium"
          >
            <Code2 className="w-3.5 h-3.5 text-blue-400" />
            <span>API</span>
          </button>
        </div>

        {isLoading ? (
          <TableSkeleton rows={8} cols={7} />
        ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-left" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                <th className="py-2.5 pr-3 font-medium w-8">#</th>
                <th className="py-2.5 pr-3 font-medium">标的</th>
                <th className="py-2.5 px-3 font-medium text-right">最新价</th>
                <th className="py-2.5 px-3 font-medium text-right">涨跌幅</th>
                <th className="py-2.5 px-3 font-medium text-right">主力净流入</th>
                <th className="py-2.5 px-3 font-medium text-right">主力占比</th>
                <th className="py-2.5 pl-3 font-medium text-right">成交额</th>
              </tr>
            </thead>
            <tbody>
              {mfRank.map((row, idx) => {
                const up = row.pct_chg >= 0
                return (
                  <tr
                    key={row.ts_code}
                    onClick={() => selectSymbol({ ts_code: row.ts_code, name: row.name, market: 'cn' })}
                    className="fin-table-row cursor-pointer"
                  >
                    <td className="py-2.5 pr-3 font-mono-num text-[11px]" style={{ color: idx < 3 ? '#f59e0b' : 'var(--text-muted)' }}>
                      {idx + 1}
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-1.5 font-medium">
                        <span className="fin-row-title transition-colors">{row.name}</span>
                        <span className="font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {row.ts_code}
                        </span>
                        <ArrowUpRight className="w-3 h-3 opacity-35 fin-row-arrow" />
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num font-semibold">{formatPrice(row.price)}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num">
                      <span className={`px-1.5 py-0.5 rounded font-semibold ${up ? 'text-up bg-up-soft' : 'text-down bg-down-soft'}`}>
                        {formatPct(row.pct_chg)}
                      </span>
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono-num font-semibold ${row.main_net_inflow >= 0 ? 'text-up' : 'text-down'}`}
                    >
                      {row.main_net_inflow > 0 ? '+' : ''}
                      {formatAmountCN(row.main_net_inflow, 'yuan')}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num">{row.main_net_pct.toFixed(2)}%</td>
                    <td className="py-2.5 pl-3 text-right font-mono-num" style={{ color: 'var(--text-secondary)' }}>
                      {formatAmountCN(row.amount, 'yuan')}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        )}
      </section>
    </div>
  )
}
