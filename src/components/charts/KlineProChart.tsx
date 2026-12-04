import { useEffect, useRef, useState } from 'react'
import { dispose, init, registerIndicator, type CandleType, type Chart, type KLineData } from 'klinecharts'
import { Code2, FlaskConical, Layers, Sparkles } from 'lucide-react'
import type { BacktestSignal } from '../../lib/backtestEngine'
import type { AdjType, KlineFreq } from '../../lib/dataService'
import { useAppStore } from '../../store/useAppStore'
import type { FactorBar, ScopeKey, SymbolItem } from '../../types/finance'
import { KlineSkeletonOverlay, TopProgressBar } from '../ui/LoadingStates'
import { SegmentedTabs } from '../ui/SegmentedTabs'

// 全局回测信号映射（按 timestamp -> BUY/SELL），供 BT_SIGNAL 指标实时绘制
let activeBacktestSignalMap = new Map<number, 'BUY' | 'SELL'>()
let btSignalRegistered = false

function ensureBacktestSignalRegistered() {
  if (btSignalRegistered) return
  btSignalRegistered = true
  registerIndicator({
    name: 'BT_SIGNAL',
    shortName: '',
    series: 'price',
    precision: 0,
    calc: (dataList) =>
      dataList.map((bar) => ({
        side: activeBacktestSignalMap.get(bar.timestamp),
      })),
    createTooltipDataSource: () => ({ name: '', calcParamsText: '', features: [], legends: [] }),
    draw: ({ ctx, chart, indicator, bounding, xAxis, yAxis }) => {
      const result = indicator.result as Array<{ side?: 'BUY' | 'SELL' }>
      const dataList = chart.getDataList()
      const visibleRange = chart.getVisibleRange()
      const minSafeY = 74
      const maxSafeY = bounding.height - 16

      for (let i = visibleRange.from; i < visibleRange.to; i++) {
        const side = result[i]?.side
        const bar = dataList[i]
        if (!side || !bar) continue
        const x = xAxis.convertToPixel(i)
        const isBuy = side === 'BUY'
        const r = 9
        const cy = isBuy
          ? Math.min(maxSafeY - r, yAxis.convertToPixel(bar.low) + 18)
          : Math.max(minSafeY + r, yAxis.convertToPixel(bar.high) - 18)

        ctx.save()
        ctx.shadowColor = isBuy ? 'rgba(59, 130, 246, 0.45)' : 'rgba(245, 158, 11, 0.45)'
        ctx.shadowBlur = 7
        ctx.beginPath()
        ctx.arc(x, cy, r, 0, Math.PI * 2)
        ctx.fillStyle = isBuy ? '#2563eb' : '#f59e0b'
        ctx.fill()
        ctx.shadowBlur = 0
        ctx.lineWidth = 1.2
        ctx.strokeStyle = 'rgba(255,255,255,0.65)'
        ctx.stroke()

        ctx.font = '700 10px "SF Mono", ui-monospace, Menlo, monospace'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = '#ffffff'
        ctx.fillText(isBuy ? 'B' : 'S', x, cy + 0.5)
        ctx.restore()
      }
      return true
    },
  })
}

interface NineTurnPoint {
  upCount?: number
  downCount?: number
  isNineUp?: boolean
  isNineDown?: boolean
}

// 精修自定义指标：神奇九转（像素级居中尖角胶囊徽章 + 顶部安全区防遮挡 + 均线防混叠描边）
let nineTurnRegistered = false
function ensureNineTurnRegistered() {
  if (nineTurnRegistered) return
  nineTurnRegistered = true
  registerIndicator<NineTurnPoint>({
    name: 'NINE_TURN',
    shortName: '',
    series: 'price',
    precision: 0,
    calc: (dataList) => {
      let up = 0
      let down = 0
      return dataList.map((bar, i) => {
        if (i < 4) return {}
        const refClose = dataList[i - 4].close
        if (bar.close > refClose) {
          up++
          down = 0
          if (up >= 6 && up <= 9) {
            const c = up
            const isNineUp = up === 9
            if (isNineUp) up = 0
            return { upCount: c, isNineUp }
          }
        } else if (bar.close < refClose) {
          down++
          up = 0
          if (down >= 6 && down <= 9) {
            const c = down
            const isNineDown = down === 9
            if (isNineDown) down = 0
            return { downCount: c, isNineDown }
          }
        } else {
          up = 0
          down = 0
        }
        return {}
      })
    },
    createTooltipDataSource: ({ indicator, crosshair }) => {
      const idx = crosshair.dataIndex
      const pt = idx != null ? indicator.result[idx] : undefined
      if (!pt || (!pt.upCount && !pt.downCount)) {
        return { name: '', calcParamsText: '', features: [], legends: [] }
      }
      if (pt.upCount) {
        return {
          name: '九转',
          calcParamsText: '',
          features: [],
          legends: [
            {
              title: '',
              value: pt.isNineUp ? '高9 · 顶部钝化结构' : `上涨计数 ${pt.upCount}/9`,
            },
          ],
        }
      }
      return {
        name: '九转',
        calcParamsText: '',
        features: [],
        legends: [
          {
            title: '',
            value: pt.isNineDown ? '低9 · 底部钝化结构' : `下跌计数 ${pt.downCount}/9`,
          },
        ],
      }
    },
    draw: ({ ctx, chart, indicator, bounding, xAxis, yAxis }) => {
      const result = indicator.result
      const dataList = chart.getDataList()
      const visibleRange = chart.getVisibleRange()
      const isDark = document.documentElement.classList.contains('dark')
      const isCN = document.documentElement.getAttribute('data-color-scheme') !== 'intl'

      // 高9警示色 / 低9机会色
      const highMain = isCN ? '#f43f5e' : '#f97316'
      const highGlow = isCN ? 'rgba(244, 63, 94, 0.35)' : 'rgba(249, 115, 22, 0.35)'
      const lowMain = isCN ? '#10b981' : '#06b6d4'
      const lowGlow = isCN ? 'rgba(16, 185, 129, 0.35)' : 'rgba(6, 182, 212, 0.35)'
      const haloStroke = isDark ? 'rgba(10, 14, 22, 0.92)' : 'rgba(255, 255, 255, 0.94)'

      // 顶部留出充足安全区（避开 OHLC + 换行的 MA 图例），底部留出安全区
      const minSafeY = 76
      const maxSafeY = bounding.height - 16

      const drawBadge = (cx: number, tipY: number, text: string, direction: 'above' | 'below', fill: string, glow: string) => {
        const w = 25
        const h = 16
        const r = 4.5
        const pointer = 4

        let boxTop: number
        let pointerTipY: number
        let pointerBaseY: number

        if (direction === 'above') {
          pointerTipY = Math.max(minSafeY + h + pointer, tipY - 4)
          pointerBaseY = pointerTipY - pointer
          boxTop = pointerBaseY - h
        } else {
          pointerTipY = Math.min(maxSafeY - h - pointer, tipY + 4)
          pointerBaseY = pointerTipY + pointer
          boxTop = pointerBaseY
        }

        const boxLeft = cx - w / 2
        const centerY = boxTop + h / 2

        ctx.save()
        // 轻微发光阴影提升层次感
        ctx.shadowColor = glow
        ctx.shadowBlur = 7
        ctx.shadowOffsetY = direction === 'above' ? 2 : -1

        // 绘制带微小指向尖角的胶囊路径
        ctx.beginPath()
        ctx.roundRect(boxLeft, boxTop, w, h, r)
        ctx.fillStyle = fill
        ctx.fill()

        // 关闭阴影绘制小三角与描边，避免双层重影
        ctx.shadowBlur = 0
        ctx.shadowOffsetY = 0
        ctx.beginPath()
        if (direction === 'above') {
          ctx.moveTo(cx - 3.5, pointerBaseY - 0.5)
          ctx.lineTo(cx + 3.5, pointerBaseY - 0.5)
          ctx.lineTo(cx, pointerTipY)
        } else {
          ctx.moveTo(cx - 3.5, pointerBaseY + 0.5)
          ctx.lineTo(cx + 3.5, pointerBaseY + 0.5)
          ctx.lineTo(cx, pointerTipY)
        }
        ctx.closePath()
        ctx.fillStyle = fill
        ctx.fill()

        // 1px 内高亮描边，强化精致感
        ctx.beginPath()
        ctx.roundRect(boxLeft + 0.5, boxTop + 0.5, w - 1, h - 1, r - 0.5)
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)'
        ctx.lineWidth = 0.8
        ctx.stroke()

        // 像素级居中文字
        ctx.font = '700 10px "SF Mono", ui-monospace, Menlo, monospace'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = '#ffffff'
        ctx.fillText(text, cx, centerY + 0.5)
        ctx.restore()
      }

      const drawStepNumber = (cx: number, y: number, text: string, color: string) => {
        const clampedY = Math.min(maxSafeY, Math.max(minSafeY, y))
        ctx.save()
        ctx.font = '600 10px "SF Mono", ui-monospace, Menlo, monospace'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        // 外描边保证压在均线上依然干净锐利
        ctx.lineWidth = 3
        ctx.lineJoin = 'round'
        ctx.strokeStyle = haloStroke
        ctx.strokeText(text, cx, clampedY)
        ctx.fillStyle = color
        ctx.fillText(text, cx, clampedY)
        ctx.restore()
      }

      for (let i = visibleRange.from; i < visibleRange.to; i++) {
        const item = result[i]
        const bar = dataList[i]
        if (!item || !bar) continue
        const x = xAxis.convertToPixel(i)

        if (item.upCount) {
          const highY = yAxis.convertToPixel(bar.high)
          if (item.isNineUp) {
            drawBadge(x, highY, '+9', 'above', highMain, highGlow)
          } else {
            drawStepNumber(x, highY - 11, String(item.upCount), isCN ? 'rgba(244, 63, 94, 0.82)' : 'rgba(249, 115, 22, 0.82)')
          }
        }

        if (item.downCount) {
          const lowY = yAxis.convertToPixel(bar.low)
          if (item.isNineDown) {
            drawBadge(x, lowY, '-9', 'below', lowMain, lowGlow)
          } else {
            drawStepNumber(x, lowY + 12, String(item.downCount), isCN ? 'rgba(16, 185, 129, 0.85)' : 'rgba(6, 182, 212, 0.85)')
          }
        }
      }
      return true
    },
  })
}

export const MAIN_INDICATORS = [
  { id: 'MA', label: 'MA 均线' },
  { id: 'EMA', label: 'EMA' },
  { id: 'BOLL', label: 'BOLL 布林' },
  { id: 'BBI', label: 'BBI 多空' },
  { id: 'SAR', label: 'SAR 转向' },
  { id: 'NINE_TURN', label: '神奇九转' },
] as const

export const SUB_INDICATORS = [
  { id: 'VOL', label: 'VOL 成交量' },
  { id: 'MACD', label: 'MACD' },
  { id: 'KDJ', label: 'KDJ' },
  { id: 'RSI', label: 'RSI' },
  { id: 'CCI', label: 'CCI' },
  { id: 'WR', label: 'WR' },
  { id: 'BIAS', label: 'BIAS' },
  { id: 'OBV', label: 'OBV' },
  { id: 'DMI', label: 'DMI' },
] as const

const FREQ_OPTIONS: Array<{ id: KlineFreq; label: string }> = [
  { id: '15m', label: '15分' },
  { id: '60m', label: '60分' },
  { id: 'D', label: '日K' },
  { id: 'W', label: '周K' },
  { id: 'M', label: '月K' },
]

const ADJ_OPTIONS: Array<{ id: AdjType; label: string }> = [
  { id: 'qfq', label: '前复权' },
  { id: 'hfq', label: '后复权' },
  { id: 'bfq', label: '不复权' },
]

const CANDLE_STYLE_OPTIONS: Array<{ id: CandleType; label: string }> = [
  { id: 'candle_solid', label: '实心K' },
  { id: 'candle_up_stroke', label: '空心阳' },
  { id: 'area', label: '面积线' },
]

interface KlineProChartProps {
  symbol: SymbolItem
  bars: FactorBar[]
  loading: boolean
  error?: string
  onRetry?: () => void
  isDemo: boolean
  freq: KlineFreq
  adj: AdjType
  mainIndicators: string[]
  subIndicators: string[]
  backtestOpen: boolean
  backtestSignals: BacktestSignal[]
  apiUsed: string
  paramsUsed: Record<string, string | number>
  onFreqChange: (f: KlineFreq) => void
  onAdjChange: (a: AdjType) => void
  onToggleMainIndicator: (ind: string) => void
  onToggleSubIndicator: (ind: string) => void
  onToggleBacktest: () => void
}

export function KlineProChart({
  symbol,
  bars,
  loading,
  error,
  onRetry,
  isDemo,
  freq,
  adj,
  mainIndicators,
  subIndicators,
  backtestOpen,
  backtestSignals,
  apiUsed,
  paramsUsed,
  onFreqChange,
  onAdjChange,
  onToggleMainIndicator,
  onToggleSubIndicator,
  onToggleBacktest,
}: KlineProChartProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<Chart | null>(null)
  const barsRef = useRef<FactorBar[]>([])
  const subPaneIdsRef = useRef<Map<string, string>>(new Map())
  const [candleType, setCandleType] = useState<CandleType>('candle_solid')

  const { theme, colorScheme, openCodeModal } = useAppStore()

  barsRef.current = bars

  // 1. 初始化 klinecharts 实例并配置主图上下安全留白
  useEffect(() => {
    ensureNineTurnRegistered()
    ensureBacktestSignalRegistered()
    const el = containerRef.current
    if (!el) return

    const chart = init(el, {
      locale: 'zh-CN',
      timezone: 'Asia/Shanghai',
    })
    if (!chart) return
    chartRef.current = chart

    // 给主图 Y 轴顶部留足 28% 净空，彻底杜绝最高价/+9标签与 MA 图例碰擦
    chart.overrideYAxis({
      paneId: 'candle_pane',
      gap: { top: 0.28, bottom: 0.14 },
    })

    chart.setDataLoader({
      getBars: ({ callback }) => {
        const list: KLineData[] = barsRef.current.map((b) => ({
          timestamp: b.timestamp,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
          volume: b.volume,
          turnover: b.turnover,
        }))
        callback(list, false)
      },
    })

    let rafId = 0
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        chart.resize()
      })
    })
    ro.observe(el)

    return () => {
      cancelAnimationFrame(rafId)
      ro.disconnect()
      subPaneIdsRef.current.clear()
      dispose(el)
      chartRef.current = null
    }
  }, [])

  // 2. 精细化金融主题样式与涨跌色同步
  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    const isDark = theme === 'dark'
    const upColor = colorScheme === 'cn' ? '#f43f5e' : '#10b981'
    const downColor = colorScheme === 'cn' ? '#10b981' : '#f43f5e'
    const gridColor = isDark ? 'rgba(148, 163, 184, 0.055)' : 'rgba(15, 23, 42, 0.055)'
    const axisLineColor = isDark ? 'rgba(148, 163, 184, 0.14)' : '#dce2ec'
    const textColor = isDark ? '#7c8ca6' : '#64748b'
    const tooltipTextColor = isDark ? '#cbd5e1' : '#334155'

    chart.setStyles({
      grid: {
        show: true,
        horizontal: { show: true, style: 'dashed', dashedValue: [3, 3], color: gridColor },
        vertical: { show: true, style: 'dashed', dashedValue: [3, 3], color: gridColor },
      },
      candle: {
        type: candleType,
        bar: {
          upColor,
          downColor,
          noChangeColor: '#64748b',
          upBorderColor: upColor,
          downBorderColor: downColor,
          noChangeBorderColor: '#64748b',
          upWickColor: upColor,
          downWickColor: downColor,
          noChangeWickColor: '#64748b',
        },
        area: {
          lineSize: 2,
          lineColor: '#3b82f6',
          smooth: true,
          backgroundColor: [
            { offset: 0, color: 'rgba(59, 130, 246, 0.24)' },
            { offset: 1, color: 'rgba(59, 130, 246, 0.01)' },
          ],
        },
        priceMark: {
          high: {
            color: isDark ? '#94a3b8' : '#475569',
            textSize: 10,
            textFamily: '"SF Mono", ui-monospace, Menlo, monospace',
          },
          low: {
            color: isDark ? '#94a3b8' : '#475569',
            textSize: 10,
            textFamily: '"SF Mono", ui-monospace, Menlo, monospace',
          },
          last: {
            upColor,
            downColor,
            noChangeColor: '#64748b',
            line: { style: 'dashed', dashedValue: [4, 4] },
            text: {
              size: 11,
              family: '"SF Mono", ui-monospace, Menlo, monospace',
              paddingLeft: 6,
              paddingRight: 6,
              paddingTop: 3,
              paddingBottom: 3,
              borderRadius: 4,
            },
          },
        },
        tooltip: {
          offsetLeft: 10,
          offsetTop: 8,
          title: {
            size: 11,
            weight: '600',
            color: isDark ? '#94a3b8' : '#475569',
          },
          legend: {
            color: tooltipTextColor,
            size: 11,
            family: '"SF Mono", ui-monospace, Menlo, monospace',
            marginTop: 4,
            marginRight: 10,
          },
        },
      },
      indicator: {
        bars: [
          {
            style: 'fill',
            borderStyle: 'solid',
            borderSize: 1,
            borderDashedValue: [2, 2],
            upColor: `${upColor}b8`,
            downColor: `${downColor}b8`,
            noChangeColor: '#64748b',
          },
        ],
        lines: [
          { smooth: false, size: 1.3, style: 'solid', dashedValue: [2, 2], color: '#f59e0b' },
          { smooth: false, size: 1.3, style: 'solid', dashedValue: [2, 2], color: '#a855f7' },
          { smooth: false, size: 1.3, style: 'solid', dashedValue: [2, 2], color: '#38bdf8' },
          { smooth: false, size: 1.3, style: 'solid', dashedValue: [2, 2], color: '#f472b6' },
          { smooth: false, size: 1.3, style: 'solid', dashedValue: [2, 2], color: '#34d399' },
        ],
        tooltip: {
          offsetLeft: 10,
          offsetTop: 6,
          title: {
            size: 11,
            color: textColor,
          },
          legend: {
            color: tooltipTextColor,
            size: 11,
            family: '"SF Mono", ui-monospace, Menlo, monospace',
            marginTop: 2,
            marginRight: 10,
          },
        },
      },
      xAxis: {
        axisLine: { color: axisLineColor },
        tickLine: { color: axisLineColor },
        tickText: {
          color: textColor,
          size: 10.5,
          family: '"SF Mono", ui-monospace, Menlo, monospace',
        },
      },
      yAxis: {
        axisLine: { color: axisLineColor },
        tickLine: { color: axisLineColor },
        tickText: {
          color: textColor,
          size: 10.5,
          family: '"SF Mono", ui-monospace, Menlo, monospace',
        },
      },
      separator: {
        size: 1,
        color: axisLineColor,
      },
      crosshair: {
        horizontal: {
          line: { style: 'dashed', dashedValue: [3, 3], color: isDark ? '#475569' : '#94a3b8' },
          text: {
            backgroundColor: '#2563eb',
            color: '#ffffff',
            size: 11,
            family: '"SF Mono", ui-monospace, Menlo, monospace',
            borderRadius: 4,
          },
        },
        vertical: {
          line: { style: 'dashed', dashedValue: [3, 3], color: isDark ? '#475569' : '#94a3b8' },
          text: {
            backgroundColor: '#2563eb',
            color: '#ffffff',
            size: 11,
            family: '"SF Mono", ui-monospace, Menlo, monospace',
            borderRadius: 4,
          },
        },
      },
    })
  }, [theme, colorScheme, candleType])

  // 3. 数据或标的更新时刷新图表
  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    const precision = symbol.market === 'crypto' ? 1 : 2
    chart.setSymbol({
      ticker: symbol.ts_code,
      pricePrecision: precision,
      volumePrecision: 0,
    })
    const periodMap: Record<KlineFreq, { type: 'minute' | 'day' | 'week' | 'month'; span: number }> = {
      '15m': { type: 'minute', span: 15 },
      '60m': { type: 'minute', span: 60 },
      D: { type: 'day', span: 1 },
      W: { type: 'week', span: 1 },
      M: { type: 'month', span: 1 },
    }
    chart.setPeriod(periodMap[freq])
    chart.resetData()
  }, [bars, symbol.ts_code, symbol.market, freq])

  // 4. 同步主图叠加指标（含回测 B/S 买卖点）
  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    const existing = chart.getIndicators({ paneId: 'candle_pane' }).map((i) => i.name)
    for (const name of existing) {
      if (name === 'BT_SIGNAL') continue
      if (!mainIndicators.includes(name)) {
        chart.removeIndicator({ paneId: 'candle_pane', name })
      }
    }
    for (const name of mainIndicators) {
      if (!existing.includes(name)) {
        chart.createIndicator({ name, paneId: 'candle_pane' }, true)
      }
    }
  }, [mainIndicators])

  // 4B. 同步回测买卖点标注
  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    activeBacktestSignalMap = new Map(backtestSignals.map((s) => [s.timestamp, s.side]))
    chart.removeIndicator({ paneId: 'candle_pane', name: 'BT_SIGNAL' })
    if (backtestOpen && backtestSignals.length > 0) {
      chart.createIndicator({ name: 'BT_SIGNAL', paneId: 'candle_pane' }, true)
    }
  }, [backtestOpen, backtestSignals])

  // 5. 同步副图指标，并为每个副图设置 28% 顶部净空防文字碰擦
  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    const paneMap = subPaneIdsRef.current

    for (const [name, paneId] of Array.from(paneMap.entries())) {
      if (!subIndicators.includes(name)) {
        chart.removeIndicator({ paneId, name })
        paneMap.delete(name)
      }
    }

    for (const name of subIndicators) {
      if (!paneMap.has(name)) {
        const createdId = chart.createIndicator(name, false)
        if (createdId) {
          const all = chart.getIndicators({ id: createdId })
          const pId = all[0]?.paneId
          if (pId) {
            paneMap.set(name, pId)
            chart.setPaneOptions({ id: pId, height: 118 })
            chart.overrideYAxis({ paneId: pId, gap: { top: 0.28, bottom: 0.12 } })
          }
        }
      }
    }
  }, [subIndicators])

  const scopeOfApi: ScopeKey =
    apiUsed.startsWith('realtime_') ? 'cnrt' : apiUsed.startsWith('hkus_') || apiUsed.startsWith('crypto_') ? 'hkus' : 'cn'

  const chartHeight = 400 + subIndicators.length * 118

  return (
    <div className="fin-card rounded-2xl overflow-hidden flex flex-col">
      <TopProgressBar active={loading} />
      {/* 顶部控制条：统一 SegmentedTabs（周期 + 复权 + 蜡烛形态） + 策略回测 + API 代码 */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b text-xs"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedTabs options={FREQ_OPTIONS} value={freq} onChange={onFreqChange} size="xs" accentActive />

          {freq === 'D' && symbol.market !== 'crypto' && (
            <SegmentedTabs options={ADJ_OPTIONS} value={adj} onChange={onAdjChange} size="xs" />
          )}

          <SegmentedTabs
            options={CANDLE_STYLE_OPTIONS}
            value={candleType}
            onChange={setCandleType}
            size="xs"
            className="hidden sm:inline-flex"
          />
        </div>

        {/* 右侧：策略回测开关 + 状态 + 代码按钮 */}
        <div className="flex items-center gap-2">
          {isDemo && (
            <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-500/12 text-amber-400 border border-amber-500/20">
              演示行情
            </span>
          )}
          <button
            type="button"
            onClick={onToggleBacktest}
            className={backtestOpen ? 'fin-btn-primary px-2.5 py-1 rounded-lg text-[11px] font-semibold' : 'fin-btn px-2.5 py-1 rounded-lg text-[11px] font-semibold'}
            style={
              !backtestOpen
                ? {
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'color-mix(in srgb, var(--accent) 42%, transparent)',
                    color: 'var(--accent)',
                  }
                : undefined
            }
          >
            <FlaskConical className="w-3.5 h-3.5" />
            <span>{backtestOpen ? '关闭回测' : '策略回测'}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              openCodeModal({
                title: `${symbol.name} K线与技术因子`,
                apiName: apiUsed,
                scope: scopeOfApi,
                params: paramsUsed,
                description: '获取复权 OHLCV 及 261 项专业技术面因子',
              })
            }
            className="fin-btn px-2.5 py-1 rounded-lg text-[11px] font-medium"
          >
            <Code2 className="w-3.5 h-3.5 text-blue-400" />
            <span>API 代码</span>
          </button>
        </div>
      </div>

      {/* 主图叠加指标栏 */}
      <div
        className="flex flex-wrap items-center gap-1.5 px-3.5 py-2 border-b text-[11px]"
        style={{ backgroundColor: 'color-mix(in srgb, var(--bg-elevated) 60%, transparent)', borderColor: 'var(--border-subtle)' }}
      >
        <span className="flex items-center gap-1 font-medium mr-1" style={{ color: 'var(--text-muted)' }}>
          <Layers className="w-3 h-3" />
          主图叠加
        </span>
        {MAIN_INDICATORS.map((ind) => {
          const active = mainIndicators.includes(ind.id)
          const isNine = ind.id === 'NINE_TURN'
          return (
            <button
              key={ind.id}
              type="button"
              onClick={() => onToggleMainIndicator(ind.id)}
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-medium ${active && !isNine ? 'fin-chip fin-chip-active' : 'fin-chip'}`}
              style={
                active && isNine
                  ? {
                      backgroundColor: 'rgba(244, 63, 94, 0.14)',
                      borderColor: 'rgba(244, 63, 94, 0.45)',
                      color: '#fb7185',
                    }
                  : undefined
              }
            >
              {isNine && <Sparkles className="w-2.5 h-2.5" />}
              <span>{ind.label}</span>
            </button>
          )
        })}
      </div>

      {/* K线主画布 + 金融骨架屏加载态 */}
      <div className="relative w-full" style={{ height: `${chartHeight}px` }}>
        <div ref={containerRef} className="w-full h-full" />
        {loading && <KlineSkeletonOverlay label={`正在加载 ${symbol.name} K线与技术因子...`} />}
        {!loading && error && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/35 backdrop-blur-[2px] p-4">
            <div className="fin-pop fin-card max-w-sm w-full p-4 rounded-xl text-center space-y-2.5">
              <div className="text-xs font-semibold text-rose-400">K 线数据获取失败</div>
              <div className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {error}
              </div>
              {onRetry && (
                <button type="button" onClick={onRetry} className="fin-btn-primary px-3.5 py-1.5 rounded-lg text-xs font-medium">
                  重新加载
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 底部副图指标栏 */}
      <div
        className="flex flex-wrap items-center gap-1.5 px-3.5 py-2 border-t text-[11px]"
        style={{ backgroundColor: 'color-mix(in srgb, var(--bg-elevated) 60%, transparent)', borderColor: 'var(--border-subtle)' }}
      >
        <span className="font-medium mr-1" style={{ color: 'var(--text-muted)' }}>
          副图指标 <span className="opacity-65">(最多3个)</span>
        </span>
        {SUB_INDICATORS.map((ind) => {
          const active = subIndicators.includes(ind.id)
          return (
            <button
              key={ind.id}
              type="button"
              onClick={() => onToggleSubIndicator(ind.id)}
              className={`px-2.5 py-0.5 rounded-full font-medium ${active ? 'fin-chip fin-chip-active' : 'fin-chip'}`}
            >
              {ind.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
