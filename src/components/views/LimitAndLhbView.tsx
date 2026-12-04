import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Code2, Flame, RefreshCw } from 'lucide-react'
import { fetchLimitAndLhb } from '../../lib/dataService'
import { formatAmountCN, formatPct, formatPrice } from '../../lib/format'
import { useAppStore } from '../../store/useAppStore'
import { TableSkeleton, TopProgressBar } from '../ui/LoadingStates'
import { SegmentedTabs } from '../ui/SegmentedTabs'

const POOL_OPTIONS = [
  { id: 'zt' as const, label: '涨停池' },
  { id: 'zb' as const, label: '炸板池' },
  { id: 'strong' as const, label: '强势股' },
  { id: 'dt' as const, label: '跌停池' },
]

export function LimitAndLhbView() {
  const { demoMode, keyInfo, selectSymbol, openCodeModal } = useAppStore()
  const [pool, setPool] = useState<'zt' | 'dt' | 'zb' | 'strong'>('zt')
  const scopeSignature = `${demoMode}-${keyInfo?.ok}-${keyInfo?.scopes?.join(',')}`

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['limit_lhb', pool, scopeSignature],
    queryFn: () => fetchLimitAndLhb(pool),
    staleTime: 60_000,
  })

  const limitPool = data?.limitPool ?? []
  const topList = data?.topList ?? []
  const isDemo = data?.isDemo ?? demoMode

  const ladderMap = new Map<number, typeof limitPool>()
  for (const item of limitPool) {
    const lv = Math.max(1, item.limit_times || 1)
    const arr = ladderMap.get(lv) ?? []
    arr.push(item)
    ladderMap.set(lv, arr)
  }
  const ladderLevels = Array.from(ladderMap.entries()).sort((a, b) => b[0] - a[0])

  const getTierStyle = (lv: number) => {
    if (lv >= 4) return { bg: 'rgba(245, 158, 11, 0.16)', border: 'rgba(245, 158, 11, 0.4)', text: '#fbbf24' }
    if (lv === 3) return { bg: 'rgba(244, 63, 94, 0.16)', border: 'rgba(244, 63, 94, 0.4)', text: '#fb7185' }
    if (lv === 2) return { bg: 'rgba(168, 85, 247, 0.15)', border: 'rgba(168, 85, 247, 0.35)', text: '#c084fc' }
    return { bg: 'var(--accent-soft)', border: 'color-mix(in srgb, var(--accent) 35%, transparent)', text: 'var(--accent)' }
  }

  return (
    <div className="space-y-4">
      {/* 1. 涨停股池与连板天梯 */}
      <section className="fin-card rounded-2xl p-4 md:p-5 overflow-hidden">
        <TopProgressBar active={isFetching} />
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-rose-500/15 text-rose-400">
              <Flame className="w-4 h-4" />
            </div>
            <h2 className="text-sm font-bold tracking-tight">盘中涨跌停股池 & 连板天梯</h2>
            <span className="font-mono-num text-[11px] px-2 py-0.5 rounded-md fin-pill" style={{ color: 'var(--text-muted)' }}>
              共 {limitPool.length} 只
            </span>
            {isDemo && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-400 border border-amber-500/20">
                演示数据
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <SegmentedTabs options={POOL_OPTIONS} value={pool} onChange={setPool} size="xs" accentActive />
            <button type="button" onClick={() => refetch()} className="fin-btn p-1.5 rounded-lg" title="刷新涨停股池">
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-blue-400' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() =>
                openCodeModal({
                  title: '东财涨停板股池',
                  apiName: 'em_limit_pool',
                  scope: 'em',
                  params: { pool },
                  description: '含首次封板时间、封单资金、炸板次数、连板高度及所属行业',
                })
              }
              className="fin-btn px-2.5 py-1 rounded-lg text-xs font-medium"
            >
              <Code2 className="w-3.5 h-3.5 text-blue-400" />
              <span>API</span>
            </button>
          </div>
        </div>

        {/* 连板高度阶梯卡片 */}
        {!isLoading && pool === 'zt' && ladderLevels.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            {ladderLevels.slice(0, 4).map(([lv, stocks]) => {
              const tier = getTierStyle(lv)
              return (
                <div key={lv} className="fin-pill p-3 rounded-xl">
                  <div className="flex items-center justify-between mb-2.5">
                    <span
                      className="px-2 py-0.5 rounded-md text-xs font-bold border"
                      style={{ backgroundColor: tier.bg, borderColor: tier.border, color: tier.text }}
                    >
                      {lv} 连板
                    </span>
                    <span className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                      {stocks.length} 只
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {stocks.slice(0, 8).map((s) => (
                      <button
                        key={s.ts_code}
                        type="button"
                        onClick={() => selectSymbol({ ts_code: s.ts_code, name: s.name, market: 'cn', industry: s.industry })}
                        className="fin-btn px-2 py-1 rounded-lg text-xs font-medium"
                      >
                        {s.name}
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* 明细表 */}
        {isLoading ? (
          <TableSkeleton rows={7} cols={8} />
        ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-left" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                <th className="py-2.5 pr-3 font-medium">股票</th>
                <th className="py-2.5 px-2 font-medium">行业</th>
                <th className="py-2.5 px-2 font-medium text-right">现价</th>
                <th className="py-2.5 px-2 font-medium text-right">涨幅</th>
                <th className="py-2.5 px-2 font-medium text-right">封单资金</th>
                <th className="py-2.5 px-2 font-medium text-right">首封时间</th>
                <th className="py-2.5 px-2 font-medium text-right">连板 / 炸板</th>
                <th className="py-2.5 pl-2 font-medium text-right">换手率</th>
              </tr>
            </thead>
            <tbody>
              {limitPool.slice(0, 25).map((row) => (
                <tr
                  key={`${row.ts_code}-${row.first_time}`}
                  onClick={() => selectSymbol({ ts_code: row.ts_code, name: row.name, market: 'cn', industry: row.industry })}
                  className="fin-table-row cursor-pointer"
                >
                  <td className="py-2.5 pr-3 font-medium">
                    <div className="flex items-center gap-1.5">
                      <span className="fin-row-title transition-colors">{row.name}</span>
                      <span className="font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {row.ts_code}
                      </span>
                      <ArrowUpRight className="w-3 h-3 opacity-35 fin-row-arrow" />
                    </div>
                  </td>
                  <td className="py-2.5 px-2" style={{ color: 'var(--text-secondary)' }}>
                    {row.industry}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono-num font-semibold">{formatPrice(row.price)}</td>
                  <td className="py-2.5 px-2 text-right font-mono-num">
                    <span className={`px-1.5 py-0.5 rounded font-semibold ${row.pct_chg >= 0 ? 'text-up bg-up-soft' : 'text-down bg-down-soft'}`}>
                      {formatPct(row.pct_chg)}
                    </span>
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono-num">{formatAmountCN(row.seal_amount, 'yuan')}</td>
                  <td className="py-2.5 px-2 text-right font-mono-num" style={{ color: 'var(--text-secondary)' }}>
                    {row.first_time}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono-num">
                    <span className="text-up font-semibold">{row.limit_times}板</span>
                    <span className="opacity-40 mx-1">/</span>
                    <span>{row.open_times}炸</span>
                  </td>
                  <td className="py-2.5 pl-2 text-right font-mono-num">{row.turnover_rate.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </section>

      {/* 2. 龙虎榜机构与游资净买 */}
      <section className="fin-card rounded-2xl p-4 md:p-5 overflow-hidden">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold tracking-tight">近期龙虎榜资金净买入明细</h2>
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
                title: '龙虎榜每日明细',
                apiName: 'em_top_list',
                scope: 'em',
                params: { limit: 60 },
                description: '获取龙虎榜上榜个股买卖额、净买额及上榜原因，可配合 em_top_detail 查看席位明细',
              })
            }
            className="fin-btn px-2.5 py-1 rounded-lg text-xs font-medium"
          >
            <Code2 className="w-3.5 h-3.5 text-blue-400" />
            <span>API</span>
          </button>
        </div>

        {isLoading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-left" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                <th className="py-2.5 pr-3 font-medium">标的</th>
                <th className="py-2.5 px-2 font-medium text-right">涨跌幅</th>
                <th className="py-2.5 px-2 font-medium text-right">龙虎榜净买额</th>
                <th className="py-2.5 px-2 font-medium text-right">买入总额</th>
                <th className="py-2.5 px-2 font-medium text-right">卖出总额</th>
                <th className="py-2.5 pl-3 font-medium">上榜原因</th>
              </tr>
            </thead>
            <tbody>
              {topList.slice(0, 20).map((row, idx) => (
                <tr
                  key={`${row.ts_code}-${idx}`}
                  onClick={() => selectSymbol({ ts_code: row.ts_code, name: row.name, market: 'cn' })}
                  className="fin-table-row cursor-pointer"
                >
                  <td className="py-2.5 pr-3 font-medium whitespace-nowrap">
                    <span className="fin-row-title transition-colors">{row.name}</span>{' '}
                    <span className="font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {row.ts_code}
                    </span>
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono-num">
                    <span className={`px-1.5 py-0.5 rounded font-semibold ${row.pct_chg >= 0 ? 'text-up bg-up-soft' : 'text-down bg-down-soft'}`}>
                      {formatPct(row.pct_chg)}
                    </span>
                  </td>
                  <td className={`py-2.5 px-2 text-right font-mono-num font-semibold ${row.lhb_net >= 0 ? 'text-up' : 'text-down'}`}>
                    {row.lhb_net > 0 ? '+' : ''}
                    {formatAmountCN(row.lhb_net, 'yuan')}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono-num">{formatAmountCN(row.lhb_buy, 'yuan')}</td>
                  <td className="py-2.5 px-2 text-right font-mono-num">{formatAmountCN(row.lhb_sell, 'yuan')}</td>
                  <td className="py-2.5 pl-3 max-w-xs truncate" style={{ color: 'var(--text-secondary)' }} title={row.reason}>
                    {row.reason}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </section>
    </div>
  )
}
