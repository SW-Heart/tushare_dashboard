import { useEffect, useMemo, useRef } from 'react'
import * as echarts from 'echarts'
import { Code2 } from 'lucide-react'
import { formatPrice } from '../../lib/format'
import { useAppStore } from '../../store/useAppStore'
import type { ChipPerf, ChipPoint, SymbolItem } from '../../types/finance'

interface ChipDistributionChartProps {
  symbol: SymbolItem
  currentPrice: number
  perf: ChipPerf
  chips: ChipPoint[]
  isDemo: boolean
}

export function ChipDistributionChart({ symbol, currentPrice, perf, chips, isDemo }: ChipDistributionChartProps) {
  const chartRef = useRef<HTMLDivElement>(null)
  const { theme, colorScheme, openCodeModal } = useAppStore()

  // 智能裁剪首尾几乎为 0 的超长尾价位，让主筹码峰饱满铺满纵轴
  const trimmedChips = useMemo(() => {
    if (chips.length <= 24) return chips
    const maxPct = Math.max(...chips.map((c) => c.percent), 0.01)
    const threshold = maxPct * 0.035

    let first = chips.findIndex((c) => c.percent >= threshold)
    let last = chips.length - 1
    for (let i = chips.length - 1; i >= 0; i--) {
      if (chips[i].percent >= threshold) {
        last = i
        break
      }
    }
    if (first < 0) first = 0

    // 确保现价与均本都在裁剪后的范围内
    chips.forEach((c, idx) => {
      if (
        (idx > 0 && chips[idx - 1].price <= currentPrice && c.price >= currentPrice) ||
        (idx > 0 && chips[idx - 1].price <= perf.weight_avg && c.price >= perf.weight_avg)
      ) {
        first = Math.min(first, idx)
        last = Math.max(last, idx)
      }
    })

    const start = Math.max(0, first - 2)
    const end = Math.min(chips.length - 1, last + 2)
    return chips.slice(start, end + 1)
  }, [chips, currentPrice, perf.weight_avg])

  // 计算 70% 筹码集中度：(cost_85 - cost_15) / (cost_85 + cost_15)
  const concentration70 = useMemo(() => {
    const sum = perf.cost_85pct + perf.cost_15pct
    if (!sum) return 0
    return ((perf.cost_85pct - perf.cost_15pct) / sum) * 100
  }, [perf.cost_15pct, perf.cost_85pct])

  useEffect(() => {
    const el = chartRef.current
    if (!el || trimmedChips.length === 0) return
    const instance = echarts.init(el)

    const isDark = theme === 'dark'
    const isCN = colorScheme === 'cn'
    const profitGrad = new echarts.graphic.LinearGradient(0, 0, 1, 0, [
      { offset: 0, color: isCN ? 'rgba(244, 63, 94, 0.35)' : 'rgba(16, 185, 129, 0.35)' },
      { offset: 1, color: isCN ? '#f43f5e' : '#10b981' },
    ])
    const lossGrad = new echarts.graphic.LinearGradient(0, 0, 1, 0, [
      { offset: 0, color: isCN ? 'rgba(59, 130, 246, 0.25)' : 'rgba(244, 63, 94, 0.25)' },
      { offset: 1, color: isCN ? '#3b82f6' : '#f43f5e' },
    ])

    const textColor = isDark ? '#7c8ca6' : '#64748b'
    const splitColor = isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.07)'
    const tagBg = isDark ? 'rgba(12, 17, 27, 0.92)' : 'rgba(255, 255, 255, 0.95)'

    const digits = currentPrice >= 10000 ? 0 : 2
    const prices = trimmedChips.map((c) => c.price.toFixed(digits))
    const leftMargin = currentPrice >= 10000 ? 64 : 54
    const seriesData = trimmedChips.map((c) => ({
      value: c.percent,
      itemStyle: {
        color: c.price <= currentPrice ? profitGrad : lossGrad,
        borderRadius: [0, 3, 3, 0],
      },
    }))

    const closestIdx = (target: number) => {
      let best = 0
      let diff = Infinity
      trimmedChips.forEach((c, idx) => {
        const d = Math.abs(c.price - target)
        if (d < diff) {
          diff = d
          best = idx
        }
      })
      return best
    }

    const avgIdx = closestIdx(perf.weight_avg)
    const curIdx = closestIdx(currentPrice)
    const curAboveAvg = curIdx >= avgIdx

    instance.setOption({
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: isDark ? '#151c29' : '#ffffff',
        borderColor: isDark ? 'rgba(148,163,184,0.22)' : '#e2e8f0',
        textStyle: { color: isDark ? '#f1f5f9' : '#0f172a', fontSize: 11.5 },
        formatter: (params: unknown) => {
          const arr = params as Array<{ name: string; value: number }>
          const p = arr[0]
          if (!p) return ''
          const priceVal = Number(p.name)
          const isProfit = priceVal <= currentPrice
          const badge = isProfit
            ? `<span style="color:#f43f5e;font-weight:600">获利盘</span>`
            : `<span style="color:#3b82f6;font-weight:600">套牢盘</span>`
          return `<div style="font-family:monospace;line-height:1.6">价位: <b>${p.name}</b> (${badge})<br/>筹码占比: <b>${p.value}%</b></div>`
        },
      },
      grid: { top: 20, right: 14, bottom: 22, left: leftMargin },
      xAxis: {
        type: 'value',
        splitNumber: 4,
        splitLine: { lineStyle: { color: splitColor, type: 'dashed' } },
        axisLabel: { color: textColor, fontSize: 10, fontFamily: 'monospace', formatter: '{value}%' },
      },
      yAxis: {
        type: 'category',
        data: prices,
        axisLine: { lineStyle: { color: splitColor } },
        axisTick: { show: false },
        axisLabel: { color: textColor, fontSize: 10, fontFamily: 'monospace' },
      },
      series: [
        {
          type: 'bar',
          data: seriesData,
          barMaxWidth: 10,
          markLine: {
            symbol: ['none', 'none'],
            silent: true,
            animation: false,
            data: [
              {
                yAxis: curIdx,
                lineStyle: { color: '#f59e0b', type: 'dashed', width: 1.5 },
                label: {
                  formatter: `现价 ${formatPrice(currentPrice)}`,
                  position: curAboveAvg ? 'insideEndTop' : 'insideEndBottom',
                  distance: 4,
                  color: '#fbbf24',
                  fontSize: 10,
                  fontWeight: 600,
                  fontFamily: 'monospace',
                  backgroundColor: tagBg,
                  borderColor: 'rgba(245, 158, 11, 0.45)',
                  borderWidth: 1,
                  borderRadius: 4,
                  padding: [2, 6],
                },
              },
              {
                yAxis: avgIdx,
                lineStyle: { color: '#a855f7', type: 'solid', width: 1.3 },
                label: {
                  formatter: `均本 ${formatPrice(perf.weight_avg)}`,
                  position: curAboveAvg ? 'insideEndBottom' : 'insideEndTop',
                  distance: 4,
                  color: '#c084fc',
                  fontSize: 10,
                  fontWeight: 600,
                  fontFamily: 'monospace',
                  backgroundColor: tagBg,
                  borderColor: 'rgba(168, 85, 247, 0.45)',
                  borderWidth: 1,
                  borderRadius: 4,
                  padding: [2, 6],
                },
              },
            ],
          },
        },
      ],
    })

    const ro = new ResizeObserver(() => instance.resize())
    ro.observe(el)
    return () => {
      ro.disconnect()
      instance.dispose()
    }
  }, [trimmedChips, currentPrice, perf.weight_avg, theme, colorScheme])

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-2.5">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold">每日筹码峰分布</span>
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
              title: `${symbol.name} 每日筹码分布与胜率`,
              apiName: 'cyq_chips',
              scope: 'cn',
              params: { ts_code: symbol.ts_code, trade_date: perf.trade_date },
              description: '搭配 cyq_perf 可同时获取获利比例（胜率）与各分位成本区间',
            })
          }
          className="p-1 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer"
          title="查看 cyq_chips 接口代码"
        >
          <Code2 className="w-3.5 h-3.5 text-blue-400" />
        </button>
      </div>

      {/* 获利盘进度 + 集中度指标卡 */}
      <div className="fin-pill p-3 rounded-xl mb-2.5 space-y-2.5">
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span style={{ color: 'var(--text-muted)' }}>获利盘比例（胜率）</span>
            <div className="flex items-center gap-2">
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/12 text-blue-400 font-mono-num">
                集中度 {concentration70.toFixed(1)}%
              </span>
              <span className="font-mono-num text-sm font-bold text-up">{perf.winner_rate.toFixed(1)}%</span>
            </div>
          </div>
          <div className="h-2 rounded-full overflow-hidden flex bg-blue-500/25">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.min(100, Math.max(0, perf.winner_rate))}%`,
                background: 'linear-gradient(90deg, rgba(244,63,94,0.65), var(--color-up))',
              }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] mt-1" style={{ color: 'var(--text-muted)' }}>
            <span>获利筹码</span>
            <span>套牢筹码 {(100 - perf.winner_rate).toFixed(1)}%</span>
          </div>
        </div>

        <div className="space-y-1.5 pt-2 border-t text-[11px]" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              加权平均成本
            </span>
            <span className="font-mono-num font-semibold text-purple-400">{formatPrice(perf.weight_avg)}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              70% 筹码成本区
            </span>
            <span className="font-mono-num font-medium">
              {formatPrice(perf.cost_15pct)}
              <span className="opacity-40 mx-1">~</span>
              {formatPrice(perf.cost_85pct)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              90% 筹码成本区
            </span>
            <span className="font-mono-num font-medium">
              {formatPrice(perf.cost_5pct)}
              <span className="opacity-40 mx-1">~</span>
              {formatPrice(perf.cost_95pct)}
            </span>
          </div>
        </div>
      </div>

      {/* 横向筹码柱图 */}
      <div ref={chartRef} className="w-full flex-1 min-h-[290px]" />
    </div>
  )
}
