import { useEffect, useRef } from 'react'
import * as echarts from 'echarts'
import { ArrowUpRight, Code2 } from 'lucide-react'
import { formatAmountCN, formatPct, formatPrice } from '../../lib/format'
import { useAppStore } from '../../store/useAppStore'
import type { CryptoFundingRateItem, CryptoTickerRow, SnapshotQuote, SymbolItem } from '../../types/finance'

interface CryptoSideCardProps {
  symbol: SymbolItem
  quote?: SnapshotQuote
  fundingHistory: CryptoFundingRateItem[]
  isDemo: boolean
}

export function CryptoSideCard({ symbol, quote, fundingHistory, isDemo }: CryptoSideCardProps) {
  const { openCodeModal } = useAppStore()
  const baseCoin = symbol.ts_code.split('-')[0] || 'BTC'
  const latestFr = fundingHistory[fundingHistory.length - 1]
  const ratePct = latestFr ? latestFr.funding_rate * 100 : null
  const annualized = ratePct != null ? ratePct * 3 * 365 : null
  const spread =
    quote?.asks?.[0] && quote?.bids?.[0] ? quote.asks[0].price - quote.bids[0].price : null

  return (
    <div className="flex flex-col h-full justify-between space-y-3">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold">加密衍生品 & 实时盘口</span>
            {isDemo && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-400 border border-amber-500/20">
                演示
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() =>
              openCodeModal({
                title: `${baseCoin} 永续合约资金费率`,
                apiName: 'crypto_funding_rate',
                scope: 'hkus',
                params: { symbol: baseCoin, history: '1' },
                description: '实时与历史 8 小时永续合约资金费率，用于监控多空杠杆情绪',
              })
            }
            className="p-1 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer"
            title="查看 crypto_funding_rate 代码"
          >
            <Code2 className="w-3.5 h-3.5 text-blue-400" />
          </button>
        </div>

        {/* 永续合约资金费率核心卡 */}
        <div className="fin-pill p-3.5 rounded-xl space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              最新永续资金费率 (8H)
            </span>
            <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-blue-500/12 text-blue-400">
              {baseCoin}-USDT-SWAP
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <span
              className={`font-mono-num text-2xl font-bold ${ratePct != null && ratePct >= 0 ? 'text-up' : 'text-down'}`}
            >
              {ratePct != null ? `${ratePct > 0 ? '+' : ''}${ratePct.toFixed(4)}%` : '—'}
            </span>
            <span className="text-[11px] font-mono-num" style={{ color: 'var(--text-secondary)' }}>
              年化 {annualized != null ? `${annualized > 0 ? '+' : ''}${annualized.toFixed(1)}%` : '—'}
            </span>
          </div>
          <div className="text-[11px] pt-2 border-t flex items-center justify-between" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
            <span>{ratePct != null ? (ratePct >= 0 ? '多头向空头付费（偏多）' : '空头向多头付费（偏空）') : '暂无费率数据'}</span>
            {latestFr?.funding_time && <span className="font-mono-num">{latestFr.funding_time.slice(5, 16)}</span>}
          </div>
        </div>

        {/* 现货最优买卖一档 */}
        <div className="fin-pill p-3.5 rounded-xl space-y-2">
          <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <span>最优买一 / 卖一 (Spot)</span>
            {spread != null && <span className="font-mono-num">点差 {spread.toFixed(2)}</span>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="p-2.5 rounded-lg bg-up-soft">
              <div className="text-[10px] opacity-75">买一价 (Bid)</div>
              <div className="font-mono-num text-sm font-bold text-up mt-0.5">
                {quote?.bids?.[0] ? formatPrice(quote.bids[0].price, 1) : '—'}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-down-soft">
              <div className="text-[10px] opacity-75">卖一价 (Ask)</div>
              <div className="font-mono-num text-sm font-bold text-down mt-0.5">
                {quote?.asks?.[0] ? formatPrice(quote.asks[0].price, 1) : '—'}
              </div>
            </div>
          </div>
        </div>

        {/* 24H 统计摘要 */}
        <div className="fin-pill p-3.5 rounded-xl space-y-2 text-xs">
          <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
            24 小时交易统计
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-muted)' }}>24H 最高价</span>
              <span className="font-mono-num font-semibold text-up">{formatPrice(quote?.high, 1)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-muted)' }}>24H 最低价</span>
              <span className="font-mono-num font-semibold text-down">{formatPrice(quote?.low, 1)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-muted)' }}>24H 成交额 (USDT)</span>
              <span className="font-mono-num font-semibold">${formatAmountCN(quote?.amount, 'yuan')}</span>
            </div>
            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--text-muted)' }}>24H 成交量 ({baseCoin})</span>
              <span className="font-mono-num font-semibold">{quote?.vol ? quote.vol.toLocaleString('en-US', { maximumFractionDigits: 1 }) : '—'}</span>
            </div>
          </div>
        </div>
      </div>

      <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
        加密货币为 7×24 小时全球连续交易，以上数据均来自实时接口 <code className="font-mono">crypto_ticker</code> 与{' '}
        <code className="font-mono">crypto_funding_rate</code>。
      </p>
    </div>
  )
}

interface CryptoBottomSectionProps {
  symbol: SymbolItem
  fundingHistory: CryptoFundingRateItem[]
  tickers: CryptoTickerRow[]
  isDemo: boolean
}

export function CryptoBottomSection({ symbol, fundingHistory, tickers, isDemo }: CryptoBottomSectionProps) {
  const chartRef = useRef<HTMLDivElement>(null)
  const { theme, colorScheme, openCodeModal, selectSymbol } = useAppStore()
  const baseCoin = symbol.ts_code.split('-')[0] || 'BTC'

  const recent = fundingHistory.slice(-40)

  useEffect(() => {
    const el = chartRef.current
    if (!el || recent.length === 0) return
    const instance = echarts.init(el)
    const isDark = theme === 'dark'
    const upColor = colorScheme === 'cn' ? '#f43f5e' : '#10b981'
    const downColor = colorScheme === 'cn' ? '#10b981' : '#f43f5e'
    const textColor = isDark ? '#7c8ca6' : '#64748b'
    const splitColor = isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.07)'

    const labels = recent.map((r) => r.funding_time.slice(5, 13))
    const seriesData = recent.map((r) => {
      const val = Number((r.funding_rate * 100).toFixed(4))
      return {
        value: val,
        itemStyle: {
          color: val >= 0 ? upColor : downColor,
          borderRadius: val >= 0 ? [3, 3, 0, 0] : [0, 0, 3, 3],
        },
      }
    })

    instance.setOption({
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: isDark ? '#151c29' : '#ffffff',
        borderColor: isDark ? 'rgba(148,163,184,0.22)' : '#e2e8f0',
        textStyle: { color: isDark ? '#f1f5f9' : '#0f172a', fontSize: 12 },
        formatter: (params: unknown) => {
          const arr = params as Array<{ name: string; value: number }>
          const p = arr[0]
          if (!p) return ''
          return `<div style="font-family:monospace">${p.name}:00<br/>资金费率: <b>${p.value > 0 ? '+' : ''}${p.value}%</b></div>`
        },
      },
      grid: { top: 20, right: 16, bottom: 26, left: 56 },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: splitColor } },
        axisTick: { show: false },
        axisLabel: { color: textColor, fontSize: 10, fontFamily: 'monospace' },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: splitColor, type: 'dashed' } },
        axisLabel: { color: textColor, fontSize: 10, fontFamily: 'monospace', formatter: '{value}%' },
      },
      series: [{ type: 'bar', data: seriesData, barMaxWidth: 12 }],
    })

    const ro = new ResizeObserver(() => instance.resize())
    ro.observe(el)
    return () => {
      ro.disconnect()
      instance.dispose()
    }
  }, [recent, theme, colorScheme])

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* 左：永续合约历史资金费率趋势 */}
      <div className="lg:col-span-6 fin-card rounded-2xl p-4 flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold tracking-tight">{baseCoin} 永续合约历史资金费率</h3>
            {isDemo && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-400 border border-amber-500/20">
                演示
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() =>
              openCodeModal({
                title: `${baseCoin} 永续合约资金费率历史`,
                apiName: 'crypto_funding_rate',
                scope: 'hkus',
                params: { symbol: baseCoin, history: '1' },
              })
            }
            className="fin-pill flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Code2 className="w-3.5 h-3.5 text-blue-400" />
            <span>API</span>
          </button>
        </div>

        {recent.length > 0 ? (
          <div ref={chartRef} className="w-full h-64" />
        ) : (
          <div className="flex-1 min-h-[240px] flex items-center justify-center text-xs" style={{ color: 'var(--text-muted)' }}>
            该交易对暂无永续资金费率记录
          </div>
        )}
      </div>

      {/* 右：主流加密货币 24H 实时行情榜 */}
      <div className="lg:col-span-6 fin-card rounded-2xl p-4 flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold tracking-tight">主流加密货币 24H 实时行情榜</h3>
            {isDemo && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-400 border border-amber-500/20">
                演示
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() =>
              openCodeModal({
                title: '加密货币实时行情榜',
                apiName: 'crypto_ticker',
                scope: 'hkus',
                params: { quote: 'USDT', inst_type: 'SPOT' },
              })
            }
            className="fin-pill flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Code2 className="w-3.5 h-3.5 text-blue-400" />
            <span>API</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-left" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                <th className="py-2 pr-2 font-medium">交易对</th>
                <th className="py-2 px-2 font-medium text-right">最新价 (USDT)</th>
                <th className="py-2 px-2 font-medium text-right">24H 涨跌</th>
                <th className="py-2 pl-2 font-medium text-right">24H 成交额</th>
              </tr>
            </thead>
            <tbody>
              {tickers.slice(0, 8).map((row) => {
                const up = row.pct_chg >= 0
                const coin = row.symbol.split('-')[0]
                return (
                  <tr
                    key={row.symbol}
                    onClick={() =>
                      selectSymbol({ ts_code: row.symbol, name: coin, market: 'crypto', industry: 'Crypto' })
                    }
                    className="fin-table-row cursor-pointer"
                  >
                    <td className="py-2 pr-2 font-mono-num font-semibold">
                      <div className="flex items-center gap-1">
                        <span className="fin-row-title transition-colors">{row.symbol}</span>
                        <ArrowUpRight className="w-3 h-3 opacity-35 fin-row-arrow" />
                      </div>
                    </td>
                    <td className="py-2 px-2 text-right font-mono-num font-semibold">
                      {formatPrice(row.price, row.price >= 100 ? 1 : 3)}
                    </td>
                    <td className="py-2 px-2 text-right font-mono-num">
                      <span className={`px-1.5 py-0.5 rounded font-semibold ${up ? 'text-up bg-up-soft' : 'text-down bg-down-soft'}`}>
                        {formatPct(row.pct_chg)}
                      </span>
                    </td>
                    <td className="py-2 pl-2 text-right font-mono-num" style={{ color: 'var(--text-secondary)' }}>
                      ${formatAmountCN(row.amount_24h, 'yuan')}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}
