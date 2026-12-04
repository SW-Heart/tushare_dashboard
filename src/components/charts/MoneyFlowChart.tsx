import { useEffect, useRef } from 'react'
import * as echarts from 'echarts'
import { Code2 } from 'lucide-react'
import { formatAmountCN, formatShortDate } from '../../lib/format'
import { useAppStore } from '../../store/useAppStore'
import type { MoneyFlowItem, SymbolItem } from '../../types/finance'

interface MoneyFlowChartProps {
  symbol: SymbolItem
  items: MoneyFlowItem[]
  isDemo: boolean
}

export function MoneyFlowChart({ symbol, items, isDemo }: MoneyFlowChartProps) {
  const chartRef = useRef<HTMLDivElement>(null)
  const { theme, colorScheme, openCodeModal } = useAppStore()

  const recent = items.slice(-25)
  const latest = recent[recent.length - 1]

  useEffect(() => {
    const el = chartRef.current
    if (!el) return
    const instance = echarts.init(el)
    const isDark = theme === 'dark'
    const isCN = colorScheme === 'cn'

    const upGrad = new echarts.graphic.LinearGradient(0, 0, 0, 1, [
      { offset: 0, color: isCN ? '#fb7185' : '#34d399' },
      { offset: 1, color: isCN ? '#e11d48' : '#059669' },
    ])
    const downGrad = new echarts.graphic.LinearGradient(0, 0, 0, 1, [
      { offset: 0, color: isCN ? '#059669' : '#e11d48' },
      { offset: 1, color: isCN ? '#34d399' : '#fb7185' },
    ])

    const textColor = isDark ? '#7c8ca6' : '#64748b'
    const splitColor = isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.07)'

    const dates = recent.map((d) => formatShortDate(d.trade_date).slice(5))
    const mainNets = recent.map((d) => {
      const val = Number(((d.buy_elg_amount - d.sell_elg_amount + d.buy_lg_amount - d.sell_lg_amount) / 10000).toFixed(2))
      return {
        value: val,
        itemStyle: {
          color: val >= 0 ? upGrad : downGrad,
          borderRadius: val >= 0 ? [4, 4, 0, 0] : [0, 0, 4, 4],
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
          const sign = p.value > 0 ? '+' : ''
          return `<div style="font-family:monospace;line-height:1.6">${p.name}<br/>主力净流入: <b>${sign}${p.value} 亿元</b></div>`
        },
      },
      grid: { top: 20, right: 14, bottom: 24, left: 48 },
      xAxis: {
        type: 'category',
        data: dates,
        axisLine: { lineStyle: { color: splitColor } },
        axisTick: { show: false },
        axisLabel: { color: textColor, fontSize: 10, fontFamily: 'monospace' },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: splitColor, type: 'dashed' } },
        axisLabel: { color: textColor, fontSize: 10, fontFamily: 'monospace', formatter: '{value}亿' },
      },
      series: [{ type: 'bar', data: mainNets, barMaxWidth: 14 }],
    })

    const ro = new ResizeObserver(() => instance.resize())
    ro.observe(el)
    return () => {
      ro.disconnect()
      instance.dispose()
    }
  }, [recent, theme, colorScheme])

  const breakdown = latest
    ? [
        { label: '超大单净额', val: latest.buy_elg_amount - latest.sell_elg_amount },
        { label: '大单净额', val: latest.buy_lg_amount - latest.sell_lg_amount },
        { label: '中单净额', val: latest.buy_md_amount - latest.sell_md_amount },
        { label: '小单净额', val: latest.buy_sm_amount - latest.sell_sm_amount },
      ]
    : []

  const maxAbs = Math.max(...breakdown.map((b) => Math.abs(b.val)), 1)

  return (
    <div className="fin-card rounded-2xl p-4 flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold tracking-tight">主力资金流向趋势</h3>
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            超大单 + 大单
          </span>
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
              title: `${symbol.name} 个股资金流向`,
              apiName: 'moneyflow',
              scope: 'cn',
              params: { ts_code: symbol.ts_code },
              description: '包含特大单、大单、中单、小单的买入/卖出金额与净流入数据',
            })
          }
          className="fin-btn px-2 py-1 rounded-lg text-[11px] font-medium"
        >
          <Code2 className="w-3.5 h-3.5 text-blue-400" />
          <span>API</span>
        </button>
      </div>

      {breakdown.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
          {breakdown.map((b) => {
            const pct = Math.max(8, Math.round((Math.abs(b.val) / maxAbs) * 100))
            return (
              <div key={b.label} className="fin-pill px-2.5 py-2 rounded-xl flex flex-col justify-between">
                <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                  {b.label}
                </div>
                <div className={`font-mono-num text-xs font-bold mt-1 ${b.val >= 0 ? 'text-up' : 'text-down'}`}>
                  {b.val > 0 ? '+' : ''}
                  {formatAmountCN(b.val, 'wan')}
                </div>
                <div className="h-1 rounded-full mt-1.5 overflow-hidden bg-slate-500/15">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: b.val >= 0 ? 'var(--color-up)' : 'var(--color-down)',
                    }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      )}

      <div ref={chartRef} className="w-full h-56" />
    </div>
  )
}
