import { useEffect, useMemo, useRef, useState } from 'react'
import * as echarts from 'echarts'
import { Check, ChevronDown, ChevronUp, Code2, Copy, FlaskConical, X } from 'lucide-react'
import {
  generateBacktestPythonCode,
  getDefaultParams,
  runBacktest,
  STRATEGIES,
  type BacktestSignal,
  type StrategyId,
} from '../../lib/backtestEngine'
import { formatPct, formatPrice, formatShortDate } from '../../lib/format'
import { useAppStore } from '../../store/useAppStore'
import type { FactorBar, SymbolItem } from '../../types/finance'

interface BacktestPanelProps {
  symbol: SymbolItem
  bars: FactorBar[]
  onSignalsChange: (signals: BacktestSignal[]) => void
  onClose: () => void
}

export function BacktestPanel({ symbol, bars, onSignalsChange, onClose }: BacktestPanelProps) {
  const { theme, colorScheme, apiKey } = useAppStore()
  const [strategyId, setStrategyId] = useState<StrategyId>('ma_cross')
  const [params, setParams] = useState<Record<string, number>>(() => getDefaultParams('ma_cross'))
  const [feeBps, setFeeBps] = useState<number>(10) // 10 bps = 0.1%
  const [showTrades, setShowTrades] = useState(false)
  const [showCode, setShowCode] = useState(false)
  const [copied, setCopied] = useState(false)

  const chartRef = useRef<HTMLDivElement>(null)

  const currentMeta = STRATEGIES.find((s) => s.id === strategyId) ?? STRATEGIES[0]

  const result = useMemo(
    () => runBacktest(bars, { id: strategyId, params, feeRate: feeBps / 10000 }),
    [bars, strategyId, params, feeBps],
  )

  useEffect(() => {
    onSignalsChange(result.signals)
    return () => onSignalsChange([])
  }, [result.signals, onSignalsChange])

  useEffect(() => {
    const el = chartRef.current
    if (!el || result.equityCurve.length === 0) return
    const instance = echarts.init(el)
    const isDark = theme === 'dark'
    const textColor = isDark ? '#7c8ca6' : '#64748b'
    const splitColor = isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.07)'
    const stratColor = result.metrics.totalReturn >= 0 ? (colorScheme === 'cn' ? '#f43f5e' : '#10b981') : '#3b82f6'

    const dates = result.equityCurve.map((p) => formatShortDate(p.date).slice(5, 16))
    const stratVals = result.equityCurve.map((p) => Number(((p.strategy - 1) * 100).toFixed(2)))
    const benchVals = result.equityCurve.map((p) => Number(((p.benchmark - 1) * 100).toFixed(2)))

    instance.setOption({
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: isDark ? '#151c29' : '#ffffff',
        borderColor: isDark ? 'rgba(148,163,184,0.22)' : '#e2e8f0',
        textStyle: { color: isDark ? '#f1f5f9' : '#0f172a', fontSize: 11.5 },
        formatter: (items: unknown) => {
          const arr = items as Array<{ seriesName: string; value: number; color: string; axisValue: string }>
          if (!arr.length) return ''
          const lines = arr.map(
            (i) =>
              `<div style="display:flex;justify-content:space-between;gap:12px"><span><span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${i.color};margin-right:6px"></span>${i.seriesName}</span><b style="font-family:monospace">${i.value > 0 ? '+' : ''}${i.value}%</b></div>`,
          )
          return `<div style="font-family:monospace;margin-bottom:4px;opacity:0.75">${arr[0].axisValue}</div>${lines.join('')}`
        },
      },
      legend: {
        top: 0,
        right: 8,
        itemWidth: 12,
        itemHeight: 8,
        textStyle: { color: textColor, fontSize: 11 },
      },
      grid: { top: 28, right: 14, bottom: 24, left: 50 },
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
        axisLabel: { color: textColor, fontSize: 10, fontFamily: 'monospace', formatter: '{value}%' },
      },
      series: [
        {
          name: `策略收益 (${currentMeta.name})`,
          type: 'line',
          data: stratVals,
          showSymbol: false,
          smooth: false,
          lineStyle: { width: 2, color: stratColor },
          itemStyle: { color: stratColor },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: `${stratColor}33` },
              { offset: 1, color: `${stratColor}02` },
            ]),
          },
        },
        {
          name: '买入持有基准',
          type: 'line',
          data: benchVals,
          showSymbol: false,
          lineStyle: { width: 1.5, type: 'dashed', color: '#94a3b8' },
          itemStyle: { color: '#94a3b8' },
        },
      ],
    })

    const ro = new ResizeObserver(() => instance.resize())
    ro.observe(el)
    return () => {
      ro.disconnect()
      instance.dispose()
    }
  }, [result, currentMeta.name, theme, colorScheme])

  const handleSelectStrategy = (id: StrategyId) => {
    setStrategyId(id)
    setParams(getDefaultParams(id))
  }

  const pyCode = useMemo(
    () => generateBacktestPythonCode(symbol, { id: strategyId, params, feeRate: feeBps / 10000 }, apiKey),
    [symbol, strategyId, params, feeBps, apiKey],
  )

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(pyCode)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore
    }
  }

  const m = result.metrics

  return (
    <div className="fin-card rounded-2xl p-4 space-y-3.5 border-blue-500/25">
      {/* 顶栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-blue-500/15 text-blue-400">
            <FlaskConical className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold tracking-tight">轻量策略回测沙盒</h3>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-medium">
                已在 K 线标注 B/S 买卖点
              </span>
            </div>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              基于当前 {bars.length} 根 K 线纯浏览器毫秒级测算 · 0 额外 API 消耗
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCode(!showCode)}
            className={showCode ? 'fin-chip fin-chip-active px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5' : 'fin-btn px-2.5 py-1 rounded-lg text-xs font-medium'}
          >
            <Code2 className="w-3.5 h-3.5 text-blue-400" />
            <span>{showCode ? '收起 Python' : 'Python 回测代码'}</span>
          </button>
          <button type="button" onClick={onClose} className="fin-icon-btn p-1.5">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 策略选择胶囊 */}
      <div className="flex flex-wrap items-center gap-1.5">
        {STRATEGIES.map((s) => {
          const active = s.id === strategyId
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => handleSelectStrategy(s.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all duration-150 cursor-pointer active:scale-[0.98] ${active ? 'fin-chip-active' : 'fin-btn'}`}
            >
              <span>{s.name}</span>
              <span className="ml-1.5 text-[10px] opacity-65">{s.shortDesc}</span>
            </button>
          )
        })}
      </div>

      {/* 策略说明 + 参数微调条 */}
      <div className="fin-pill p-3 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
        <span style={{ color: 'var(--text-secondary)' }}>规则：{currentMeta.ruleSummary}</span>
        <div className="flex flex-wrap items-center gap-3">
          {currentMeta.paramDefs.map((p) => (
            <label key={p.key} className="flex items-center gap-1.5">
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {p.label}
              </span>
              <input
                type="number"
                min={p.min}
                max={p.max}
                step={p.step}
                value={params[p.key] ?? p.defaultVal}
                onChange={(e) => {
                  const val = Number(e.target.value)
                  if (Number.isFinite(val)) setParams((prev) => ({ ...prev, [p.key]: val }))
                }}
                className="fin-input w-16 h-7 px-2 rounded-lg font-mono-num text-xs text-center"
              />
            </label>
          ))}
          <label className="flex items-center gap-1.5">
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              单边费率(‰)
            </span>
            <input
              type="number"
              min={0}
              max={10}
              step={0.5}
              value={feeBps / 10}
              onChange={(e) => {
                const v = Number(e.target.value)
                if (Number.isFinite(v) && v >= 0) setFeeBps(Math.round(v * 10))
              }}
              className="fin-input w-14 h-7 px-2 rounded-lg font-mono-num text-xs text-center"
            />
          </label>
        </div>
      </div>

      {/* 6 大核心绩效卡 */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          { label: '策略累计收益', val: formatPct(m.totalReturn), cls: m.totalReturn >= 0 ? 'text-up' : 'text-down' },
          { label: '超额收益 (Alpha)', val: formatPct(m.excessReturn), cls: m.excessReturn >= 0 ? 'text-up' : 'text-down' },
          { label: '买入持有基准', val: formatPct(m.benchmarkReturn), cls: m.benchmarkReturn >= 0 ? 'text-up' : 'text-down' },
          { label: '策略胜率', val: `${m.winRate.toFixed(1)}%`, cls: m.winRate >= 50 ? 'text-up' : '' },
          { label: '最大回撤', val: `-${m.maxDrawdown.toFixed(2)}%`, cls: 'text-down' },
          { label: '交易次数 / 盈亏比', val: `${m.tradeCount}次 · ${m.profitFactor.toFixed(2)}` },
        ].map((card) => (
          <div key={card.label} className="fin-pill px-3 py-2.5 rounded-xl">
            <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              {card.label}
            </div>
            <div className={`font-mono-num text-sm font-bold mt-0.5 ${card.cls || ''}`}>{card.val}</div>
          </div>
        ))}
      </div>

      {/* 净值曲线图 */}
      <div ref={chartRef} className="w-full h-52" />

      {/* 可展开 Python 回测代码 */}
      {showCode && (
        <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">等价 Python 回测脚本（已代入你的 Key 与参数）</span>
            <button
              type="button"
              onClick={handleCopyCode}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-white cursor-pointer"
              style={{ backgroundColor: copied ? '#10b981' : 'var(--accent)' }}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? '已复制' : '复制脚本'}</span>
            </button>
          </div>
          <pre
            className="p-3 rounded-xl border text-[11.5px] font-mono overflow-x-auto max-h-64 leading-relaxed"
            style={{ backgroundColor: 'var(--bg-page)', borderColor: 'var(--border-subtle)' }}
          >
            {pyCode}
          </pre>
        </div>
      )}

      {/* 可折叠逐笔交易记录 */}
      <div className="pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
        <button
          type="button"
          onClick={() => setShowTrades(!showTrades)}
          className="flex items-center gap-1.5 text-xs font-medium cursor-pointer hover:opacity-80"
          style={{ color: 'var(--text-secondary)' }}
        >
          {showTrades ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>历史逐笔交易明细（共 {result.trades.length} 笔，平均持仓 {m.avgHoldingBars.toFixed(1)} 根）</span>
        </button>

        {showTrades && (
          <div className="mt-2.5 overflow-x-auto max-h-56">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                  <th className="py-1.5 pr-2 font-medium">#</th>
                  <th className="py-1.5 px-2 font-medium">买入日期</th>
                  <th className="py-1.5 px-2 font-medium text-right">买价</th>
                  <th className="py-1.5 px-2 font-medium">卖出日期</th>
                  <th className="py-1.5 px-2 font-medium text-right">卖价</th>
                  <th className="py-1.5 px-2 font-medium text-right">持仓</th>
                  <th className="py-1.5 pl-2 font-medium text-right">单笔收益</th>
                </tr>
              </thead>
              <tbody>
                {result.trades.map((t, idx) => (
                  <tr key={idx} className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                    <td className="py-1.5 pr-2 font-mono-num" style={{ color: 'var(--text-muted)' }}>
                      {idx + 1}
                    </td>
                    <td className="py-1.5 px-2 font-mono-num">{formatShortDate(t.entryDate)}</td>
                    <td className="py-1.5 px-2 text-right font-mono-num">{formatPrice(t.entryPrice)}</td>
                    <td className="py-1.5 px-2 font-mono-num">
                      {formatShortDate(t.exitDate)}
                      {t.isOpen && <span className="ml-1 text-[10px] text-amber-400">(持仓中)</span>}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono-num">{formatPrice(t.exitPrice)}</td>
                    <td className="py-1.5 px-2 text-right font-mono-num">{t.holdingBars}根</td>
                    <td className={`py-1.5 pl-2 text-right font-mono-num font-semibold ${t.returnPct >= 0 ? 'text-up' : 'text-down'}`}>
                      {formatPct(t.returnPct)}
                    </td>
                  </tr>
                ))}
                {result.trades.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                      当前参数下区间内无触发信号，可尝试调整策略参数
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
