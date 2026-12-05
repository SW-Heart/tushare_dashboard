import { useCallback, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Bot, Code2, ExternalLink, RefreshCw, Star } from 'lucide-react'
import type { BacktestSignal } from '../../lib/backtestEngine'
import {
  fetchChipDistribution,
  fetchCryptoAnalytics,
  fetchHkusAnalytics,
  fetchKlineData,
  fetchQuoteSnapshot,
  fetchStockContext,
  fetchStockMoneyFlow,
  type AdjType,
  type KlineFreq,
} from '../../lib/dataService'
import { formatAmountCN, formatPct, formatPrice, formatShortDate, formatVolume, parseTradeTimestamp } from '../../lib/format'
import { useAppStore } from '../../store/useAppStore'
import { BacktestPanel } from '../charts/BacktestPanel'
import { ChipDistributionChart } from '../charts/ChipDistributionChart'
import { CryptoBottomSection, CryptoSideCard } from '../charts/CryptoAnalyticsSection'
import { HkusBottomSection, HkusSideCard } from '../charts/HkusAnalyticsSection'
import { KlineProChart } from '../charts/KlineProChart'
import { MoneyFlowChart } from '../charts/MoneyFlowChart'
import { ChipsSkeleton, TopProgressBar } from '../ui/LoadingStates'
import { SegmentedTabs } from '../ui/SegmentedTabs'

export function StockTerminalView() {
  const { selectedSymbol, watchlist, toggleWatchlist, demoMode, keyInfo, openCodeModal } = useAppStore()
  const [freq, setFreq] = useState<KlineFreq>('D')
  const [adj, setAdj] = useState<AdjType>('qfq')
  const [mainIndicators, setMainIndicators] = useState<string[]>(['MA', 'NINE_TURN'])
  const [subIndicators, setSubIndicators] = useState<string[]>(['VOL', 'MACD'])
  const [sidePanel, setSidePanel] = useState<'chips' | 'orderbook'>('chips')
  const [backtestOpen, setBacktestOpen] = useState(false)
  const [backtestSignals, setBacktestSignals] = useState<BacktestSignal[]>([])

  const handleBacktestSignals = useCallback((sigs: BacktestSignal[]) => {
    setBacktestSignals(sigs)
  }, [])

  const isCN = selectedSymbol.market === 'cn' || selectedSymbol.market === 'etf' || selectedSymbol.market === 'index'
  const isCrypto = selectedSymbol.market === 'crypto'
  const isHkus = selectedSymbol.market === 'hk' || selectedSymbol.market === 'us'

  const scopeSignature = `${demoMode}-${keyInfo?.ok}-${keyInfo?.scopes?.join(',')}`

  const klineQuery = useQuery({
    queryKey: ['kline', selectedSymbol.ts_code, freq, adj, scopeSignature],
    queryFn: () => fetchKlineData(selectedSymbol, freq, adj),
    staleTime: freq === '15m' || freq === '60m' ? 30_000 : 5 * 60_000,
  })

  const bars = klineQuery.data?.bars ?? []

  const quoteQuery = useQuery({
    queryKey: ['quote', selectedSymbol.ts_code, scopeSignature, bars.length],
    queryFn: () => fetchQuoteSnapshot(selectedSymbol, bars),
    staleTime: 15_000,
    enabled: bars.length > 0 || !klineQuery.isLoading,
  })

  // 仅 A 股才拉取筹码、资金流与 A 股题材公告
  const chipsQuery = useQuery({
    queryKey: ['chips', selectedSymbol.ts_code, scopeSignature, bars.length],
    queryFn: () => fetchChipDistribution(selectedSymbol, bars),
    staleTime: 10 * 60_000,
    enabled: isCN && bars.length > 0,
  })

  const mfQuery = useQuery({
    queryKey: ['moneyflow', selectedSymbol.ts_code, scopeSignature, bars.length],
    queryFn: () => fetchStockMoneyFlow(selectedSymbol, bars),
    staleTime: 10 * 60_000,
    enabled: isCN && bars.length > 0,
  })

  const contextQuery = useQuery({
    queryKey: ['context', selectedSymbol.ts_code, scopeSignature],
    queryFn: () => fetchStockContext(selectedSymbol),
    staleTime: 15 * 60_000,
    enabled: isCN,
  })

  // 仅加密货币拉取永续资金费率与主流币种实时行情
  const cryptoQuery = useQuery({
    queryKey: ['crypto_analytics', selectedSymbol.ts_code, scopeSignature],
    queryFn: () => fetchCryptoAnalytics(selectedSymbol),
    staleTime: 60_000,
    enabled: isCrypto,
  })

  // 仅港美股拉取公司概况、财务指标、分析师评级与港股公告/SEC文件
  const hkusQuery = useQuery({
    queryKey: ['hkus_analytics', selectedSymbol.ts_code, scopeSignature],
    queryFn: () => fetchHkusAnalytics(selectedSymbol),
    staleTime: 15 * 60_000,
    enabled: isHkus,
  })

  const quote = quoteQuery.data
  const mergedBars = useMemo(() => {
    if (selectedSymbol.market !== 'cn' || freq !== 'D' || !quote?.isRealtime || !quote.trade_time || bars.length === 0) {
      return bars
    }
    const m = quote.trade_time.match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (!m) return bars
    const rtDate = `${m[1]}${m[2]}${m[3]}`
    const last = bars[bars.length - 1]
    const lastDateDigits = last.trade_date.replace(/\D/g, '').slice(0, 8)
    if (rtDate > lastDateDigits && quote.open > 0 && quote.price > 0) {
      return [
        ...bars,
        {
          trade_date: rtDate,
          timestamp: parseTradeTimestamp(rtDate),
          open: quote.open,
          high: Math.max(quote.high, quote.price),
          low: Math.min(quote.low, quote.price),
          close: quote.price,
          volume: Math.round(quote.vol / 100),
          turnover: quote.amount,
          pct_chg: quote.pct_chg,
        },
      ]
    }
    return bars
  }, [bars, freq, quote, selectedSymbol.market])

  const isStar = watchlist.some((w) => w.ts_code === selectedSymbol.ts_code)
  const isUp = (quote?.pct_chg ?? 0) >= 0

  const intradayPct = useMemo(() => {
    if (!quote || quote.high <= quote.low) return 50
    return Math.min(100, Math.max(0, ((quote.price - quote.low) / (quote.high - quote.low)) * 100))
  }, [quote])

  const handleToggleMain = (ind: string) => {
    setMainIndicators((prev) => (prev.includes(ind) ? prev.filter((x) => x !== ind) : [...prev, ind]))
  }

  const handleToggleSub = (ind: string) => {
    setSubIndicators((prev) => {
      if (prev.includes(ind)) return prev.filter((x) => x !== ind)
      if (prev.length >= 3) return [...prev.slice(1), ind]
      return [...prev, ind]
    })
  }

  const refreshAll = () => {
    klineQuery.refetch()
    quoteQuery.refetch()
    if (isCrypto) cryptoQuery.refetch()
  }

  const bidTotal = (quote?.bids ?? []).reduce((s, r) => s + r.vol, 0)
  const askTotal = (quote?.asks ?? []).reduce((s, r) => s + r.vol, 0)
  const bidRatio = bidTotal + askTotal > 0 ? (bidTotal / (bidTotal + askTotal)) * 100 : 50

  // 按资产类别定制顶部指标条，绝不给加密货币乱显示 PE / 换手率
  const headerMetrics = isCrypto
    ? [
        { label: '24H 开盘', val: formatPrice(quote?.open, 1) },
        { label: '24H 最高', val: formatPrice(quote?.high, 1), cls: 'text-up' },
        { label: '24H 最低', val: formatPrice(quote?.low, 1), cls: 'text-down' },
        { label: '24H 成交额 (USDT)', val: quote?.amount ? `$${formatAmountCN(quote.amount, 'yuan')}` : '—' },
        { label: '24H 成交量', val: quote?.vol ? quote.vol.toLocaleString('en-US', { maximumFractionDigits: 1 }) : '—' },
        { label: '买一价', val: quote?.bids?.[0] ? formatPrice(quote.bids[0].price, 1) : '—', cls: 'text-up' },
        { label: '卖一价', val: quote?.asks?.[0] ? formatPrice(quote.asks[0].price, 1) : '—', cls: 'text-down' },
      ]
    : [
        { label: '今开', val: formatPrice(quote?.open) },
        { label: '最高', val: formatPrice(quote?.high), cls: 'text-up' },
        { label: '最低', val: formatPrice(quote?.low), cls: 'text-down' },
        { label: '昨收', val: formatPrice(quote?.pre_close) },
        { label: '成交额', val: formatAmountCN(quote?.amount, 'yuan') },
        { label: '换手率', val: quote?.turnover_rate != null ? `${quote.turnover_rate.toFixed(2)}%` : '—' },
        { label: '量比', val: quote?.volume_ratio != null ? quote.volume_ratio.toFixed(2) : '—' },
        { label: 'PE(TTM)', val: quote?.pe_ttm != null ? quote.pe_ttm.toFixed(1) : '—' },
        { label: 'PB', val: quote?.pb != null ? quote.pb.toFixed(2) : '—' },
        { label: '总市值', val: quote?.total_mv != null ? `${quote.total_mv.toFixed(0)}亿` : '—' },
      ]

  return (
    <div className="space-y-4">
      {/* 1. 顶部金融行情抬头条 */}
      <section className="fin-card rounded-2xl p-4 md:p-5 overflow-hidden">
        <TopProgressBar active={quoteQuery.isFetching} />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-wrap items-center gap-6">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight">{quote?.name || selectedSymbol.name}</h1>
                <span
                  className="fin-pill font-mono-num text-[11px] font-medium px-2 py-0.5 rounded-md"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {selectedSymbol.ts_code}
                </span>
                {selectedSymbol.industry && (
                  <span
                    className="text-[11px] font-medium px-2 py-0.5 rounded-md"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    {selectedSymbol.industry}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => toggleWatchlist(selectedSymbol)}
                  title={isStar ? '移出自选' : '加入自选'}
                  className="p-1 rounded-lg cursor-pointer hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <Star className="w-4 h-4" fill={isStar ? '#f59e0b' : 'none'} style={{ color: isStar ? '#f59e0b' : 'var(--text-muted)' }} />
                </button>
              </div>

              <div className="flex flex-wrap items-baseline gap-3 mt-2">
                <span className={`font-mono-num text-3xl md:text-[34px] font-bold leading-none tracking-tight ${isUp ? 'text-up' : 'text-down'}`}>
                  {formatPrice(quote?.price, isCrypto ? 1 : 2)}
                </span>
                <span
                  className={`font-mono-num text-xs font-semibold px-2.5 py-1 rounded-lg ${isUp ? 'text-up bg-up-soft' : 'text-down bg-down-soft'}`}
                >
                  {quote ? `${quote.change > 0 ? '+' : ''}${formatPrice(quote.change, isCrypto ? 1 : 2)}  ${formatPct(quote.pct_chg)}` : '—'}
                </span>
                <span className="text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                  {quote?.trade_time || '更新中'}
                </span>
              </div>
            </div>

            {quote && quote.high > quote.low && (
              <div className="hidden md:flex flex-col gap-1.5 min-w-[180px] pl-6 border-l" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center justify-between text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                  <span>{isCrypto ? '24H 振幅区间' : '日内振幅区间'}</span>
                  <span className="font-mono-num">
                    {(((quote.high - quote.low) / (quote.pre_close || quote.low)) * 100).toFixed(2)}%
                  </span>
                </div>
                <div className="relative h-1.5 rounded-full overflow-visible" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                  <div
                    className="absolute inset-y-0 left-0 rounded-full opacity-50"
                    style={{
                      width: `${intradayPct}%`,
                      background: 'linear-gradient(90deg, var(--color-down), var(--color-up))',
                    }}
                  />
                  <div
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full border-2 shadow"
                    style={{
                      left: `${intradayPct}%`,
                      backgroundColor: isUp ? 'var(--color-up)' : 'var(--color-down)',
                      borderColor: 'var(--bg-surface)',
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10.5px] font-mono-num">
                  <span className="text-down">低 {formatPrice(quote.low, isCrypto ? 1 : 2)}</span>
                  <span className="text-up">高 {formatPrice(quote.high, isCrypto ? 1 : 2)}</span>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {keyInfo?.ok && keyInfo.scopes.includes('ai') && !isCrypto && (
              <a
                href={`/research/?q=${encodeURIComponent(`深度分析 ${selectedSymbol.name}（${selectedSymbol.ts_code}），现在值得买吗？`)}`}
                target="_blank"
                rel="noopener"
                className="fin-btn px-3 py-1.5 rounded-lg text-xs font-medium"
                title="在投研助手中生成这只股票的深度研究（新标签页）"
              >
                <Bot className="w-3.5 h-3.5 text-cyan-400" />
                <span>AI 分析</span>
              </a>
            )}
            <button type="button" onClick={refreshAll} className="fin-btn px-3 py-1.5 rounded-lg text-xs font-medium">
              <RefreshCw className={`w-3.5 h-3.5 ${quoteQuery.isFetching ? 'animate-spin text-blue-400' : ''}`} />
              <span>刷新</span>
            </button>
            <button
              type="button"
              onClick={() =>
                openCodeModal({
                  title: `${selectedSymbol.name} 实时行情快照`,
                  apiName: isCrypto ? 'crypto_ticker' : isHkus ? 'hkus_quote' : 'realtime_quote',
                  scope: isCN ? 'cnrt' : 'hkus',
                  params: isCrypto ? { symbol: selectedSymbol.ts_code } : { ts_code: selectedSymbol.ts_code },
                  description: isCrypto ? '加密货币现货/永续实时价格、最优买卖价与24H成交额' : '实时行情快照与核心估值指标',
                })
              }
              className="fin-btn px-3 py-1.5 rounded-lg text-xs font-medium"
            >
              <Code2 className="w-3.5 h-3.5 text-blue-400" />
              <span>快照 API</span>
            </button>
          </div>
        </div>

        <div
          className={`grid grid-cols-2 sm:grid-cols-4 ${isCrypto ? 'lg:grid-cols-7' : 'lg:grid-cols-10'} gap-x-4 gap-y-3 mt-4 pt-3.5 border-t text-xs`}
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {headerMetrics.map((m) => (
            <div key={m.label} className="flex flex-col">
              <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                {m.label}
              </span>
              <span className={`font-mono-num text-[13px] font-semibold mt-0.5 ${m.cls || ''}`}>{m.val}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 2. 主体双栏：专业 K线 + 按资产类别切换的专属右侧面板 */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 2xl:col-span-9 min-w-0 space-y-4">
          <KlineProChart
            symbol={selectedSymbol}
            bars={mergedBars}
            loading={klineQuery.isLoading}
            error={klineQuery.isError ? (klineQuery.error as Error)?.message || 'K线数据加载失败' : undefined}
            onRetry={() => klineQuery.refetch()}
            isDemo={klineQuery.data?.isDemo ?? demoMode}
            freq={freq}
            adj={adj}
            mainIndicators={mainIndicators}
            subIndicators={subIndicators}
            backtestOpen={backtestOpen}
            backtestSignals={backtestSignals}
            apiUsed={klineQuery.data?.apiUsed ?? 'stk_factor_pro'}
            paramsUsed={klineQuery.data?.paramsUsed ?? { ts_code: selectedSymbol.ts_code }}
            onFreqChange={setFreq}
            onAdjChange={setAdj}
            onToggleMainIndicator={handleToggleMain}
            onToggleSubIndicator={handleToggleSub}
            onToggleBacktest={() => setBacktestOpen((v) => !v)}
          />

          {backtestOpen && mergedBars.length > 0 && (
            <BacktestPanel
              symbol={selectedSymbol}
              bars={mergedBars}
              onSignalsChange={handleBacktestSignals}
              onClose={() => setBacktestOpen(false)}
            />
          )}
        </div>

        {/* 右侧面板：A股显示筹码/五档 | 加密货币显示资金费率/盘口 | 港美股显示估值/机构评级 */}
        <div className="xl:col-span-4 2xl:col-span-3 fin-card rounded-2xl p-4 flex flex-col min-h-[500px]">
          {isCrypto ? (
            <CryptoSideCard
              symbol={selectedSymbol}
              quote={quote}
              fundingHistory={cryptoQuery.data?.fundingHistory ?? []}
              isDemo={cryptoQuery.data?.isDemo ?? demoMode}
            />
          ) : isHkus ? (
            <HkusSideCard
              symbol={selectedSymbol}
              indicator={hkusQuery.data?.indicator ?? null}
              rating={hkusQuery.data?.rating ?? null}
              isDemo={hkusQuery.data?.isDemo ?? demoMode}
            />
          ) : (
            <>
              <SegmentedTabs
                options={[
                  { id: 'chips' as const, label: '筹码分布与胜率' },
                  { id: 'orderbook' as const, label: '实时五档盘口' },
                ]}
                value={sidePanel}
                onChange={setSidePanel}
                size="sm"
                fullWidth
                className="mb-3"
              />

              {sidePanel === 'chips' ? (
                chipsQuery.isLoading ? (
                  <ChipsSkeleton />
                ) : chipsQuery.data ? (
                  <ChipDistributionChart
                    symbol={selectedSymbol}
                    currentPrice={quote?.price ?? bars[bars.length - 1]?.close ?? 0}
                    perf={chipsQuery.data.perf}
                    chips={chipsQuery.data.chips}
                    isDemo={chipsQuery.data.isDemo}
                  />
                ) : (
                  <div className="flex-1 flex items-center justify-center text-xs text-center p-4" style={{ color: 'var(--text-muted)' }}>
                    该标的暂无筹码分布数据
                  </div>
                )
              ) : (
                <div className="flex-1 flex flex-col justify-between">
                  {quote?.asks?.length || quote?.bids?.length ? (
                    <div className="space-y-3">
                      <div className="fin-pill p-2.5 rounded-xl">
                        <div className="flex items-center justify-between text-[10.5px] mb-1.5">
                          <span className="text-up font-medium">买盘 {bidRatio.toFixed(0)}%</span>
                          <span style={{ color: 'var(--text-muted)' }}>五档挂单比</span>
                          <span className="text-down font-medium">卖盘 {(100 - bidRatio).toFixed(0)}%</span>
                        </div>
                        <div className="h-1.5 rounded-full overflow-hidden flex gap-0.5">
                          <div style={{ width: `${bidRatio}%`, backgroundColor: 'var(--color-up)' }} />
                          <div style={{ width: `${100 - bidRatio}%`, backgroundColor: 'var(--color-down)' }} />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between px-2 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                          <span>卖盘档位</span>
                          <span>委托价</span>
                          <span>挂单量</span>
                        </div>
                        {[...(quote.asks ?? [])].reverse().map((row, idx) => {
                          const lv = (quote.asks?.length ?? 0) - idx
                          const maxVol = Math.max(...(quote.asks ?? []).map((x) => x.vol), ...(quote.bids ?? []).map((x) => x.vol), 1)
                          const w = Math.min(100, (row.vol / maxVol) * 100)
                          return (
                            <div key={`ask-${lv}`} className="relative flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-mono-num overflow-hidden">
                              <div className="absolute right-0 top-0 bottom-0 bg-down-soft rounded-r-lg" style={{ width: `${w}%` }} />
                              <span className="relative z-10 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                卖{lv}
                              </span>
                              <span className="relative z-10 font-semibold text-down">{formatPrice(row.price)}</span>
                              <span className="relative z-10">{formatVolume(row.vol)}</span>
                            </div>
                          )
                        })}
                      </div>

                      <div className="fin-pill py-2.5 text-center rounded-xl font-mono-num text-xl font-bold">
                        <span className={isUp ? 'text-up' : 'text-down'}>{formatPrice(quote.price)}</span>
                      </div>

                      <div className="space-y-1">
                        {(quote.bids ?? []).map((row, idx) => {
                          const maxVol = Math.max(...(quote.asks ?? []).map((x) => x.vol), ...(quote.bids ?? []).map((x) => x.vol), 1)
                          const w = Math.min(100, (row.vol / maxVol) * 100)
                          return (
                            <div key={`bid-${idx}`} className="relative flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-mono-num overflow-hidden">
                              <div className="absolute right-0 top-0 bottom-0 bg-up-soft rounded-r-lg" style={{ width: `${w}%` }} />
                              <span className="relative z-10 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                买{idx + 1}
                              </span>
                              <span className="relative z-10 font-semibold text-up">{formatPrice(row.price)}</span>
                              <span className="relative z-10">{formatVolume(row.vol)}</span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="flex-1 flex items-center justify-center text-xs text-center p-4" style={{ color: 'var(--text-muted)' }}>
                      当前标的暂无五档盘口数据（A股实时五档需开通 cnrt 权限）
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* 3. 下方专属深度分析模块（按资产市场切换，实盘模式零假数据） */}
      {isCrypto ? (
        <CryptoBottomSection
          symbol={selectedSymbol}
          fundingHistory={cryptoQuery.data?.fundingHistory ?? []}
          tickers={cryptoQuery.data?.tickers ?? []}
          isDemo={cryptoQuery.data?.isDemo ?? demoMode}
        />
      ) : isHkus ? (
        <HkusBottomSection
          symbol={selectedSymbol}
          company={hkusQuery.data?.company ?? null}
          hkAnnouncements={hkusQuery.data?.hkAnnouncements ?? []}
          secFilings={hkusQuery.data?.secFilings ?? []}
          isDemo={hkusQuery.data?.isDemo ?? demoMode}
        />
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6">
            <MoneyFlowChart
              symbol={selectedSymbol}
              items={mfQuery.data?.items ?? []}
              isDemo={mfQuery.data?.isDemo ?? demoMode}
            />
          </div>

          <div className="lg:col-span-6 fin-card rounded-2xl p-4 flex flex-col gap-4">
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold tracking-tight">核心题材与亮点</h3>
                  {contextQuery.data?.isDemoThemes && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-400 border border-amber-500/20">
                      演示
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openCodeModal({
                      title: `${selectedSymbol.name} 核心题材`,
                      apiName: 'em_core_theme',
                      scope: 'em',
                      params: { ts_code: selectedSymbol.ts_code },
                    })
                  }
                  className="p-1 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer"
                  title="查看 em_core_theme 代码"
                >
                  <Code2 className="w-3.5 h-3.5 text-blue-400" />
                </button>
              </div>
              <div className="space-y-2">
                {(contextQuery.data?.themes ?? []).length > 0 ? (
                  (contextQuery.data?.themes ?? []).slice(0, 3).map((t, i) => (
                    <div key={i} className="fin-pill p-3 rounded-xl text-xs">
                      <div className="flex items-center gap-2 mb-1">
                        <span
                          className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          {t.category}
                        </span>
                        <span className="font-semibold">{t.keyword}</span>
                      </div>
                      <p className="leading-relaxed line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
                        {t.content}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    暂无核心题材数据（需开通 em 权限）
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold">最新券商研报</span>
                  <button
                    type="button"
                    onClick={() =>
                      openCodeModal({
                        title: `${selectedSymbol.name} 券商研报`,
                        apiName: 'info_research_report',
                        scope: 'info',
                        params: { ts_code: selectedSymbol.ts_code, report_type: 'stock', limit: 20 },
                      })
                    }
                    className="p-1 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <Code2 className="w-3 h-3 text-blue-400" />
                  </button>
                </div>
                <div className="space-y-1.5">
                  {(contextQuery.data?.reports ?? []).length > 0 ? (
                    (contextQuery.data?.reports ?? []).slice(0, 3).map((r, idx) => (
                      <a
                        key={idx}
                        href={r.pdf_url || r.url || '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="fin-interactive-card block p-2.5 rounded-xl text-xs"
                      >
                        <div className="font-medium line-clamp-1">{r.title}</div>
                        <div className="flex items-center justify-between mt-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          <span className="flex items-center gap-1.5">
                            <span>{r.org}</span>
                            <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-400">
                              {r.rating}
                            </span>
                          </span>
                          <span className="font-mono-num">{formatShortDate(r.publish_date)}</span>
                        </div>
                      </a>
                    ))
                  ) : (
                    <div className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                      暂无近期研报
                    </div>
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold">上市公司公告</span>
                  <button
                    type="button"
                    onClick={() =>
                      openCodeModal({
                        title: `${selectedSymbol.name} 上市公司公告`,
                        apiName: 'info_announcement',
                        scope: 'info',
                        params: { ts_code: selectedSymbol.ts_code, limit: 20 },
                      })
                    }
                    className="p-1 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <Code2 className="w-3 h-3 text-blue-400" />
                  </button>
                </div>
                <div className="space-y-1.5">
                  {(contextQuery.data?.announcements ?? []).length > 0 ? (
                    (contextQuery.data?.announcements ?? []).slice(0, 3).map((a, idx) => (
                      <a
                        key={idx}
                        href={a.url || '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="fin-interactive-card flex items-start justify-between gap-2 p-2.5 rounded-xl text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium line-clamp-1">{a.title}</div>
                          <div className="font-mono-num text-[11px] mt-1.5" style={{ color: 'var(--text-muted)' }}>
                            {formatShortDate(a.ann_date)}
                          </div>
                        </div>
                        <ExternalLink className="w-3 h-3 shrink-0 mt-0.5 opacity-45" />
                      </a>
                    ))
                  ) : (
                    <div className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                      暂无近期公告
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
