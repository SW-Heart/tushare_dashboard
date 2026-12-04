import { useAppStore } from '../store/useAppStore'
import type {
  AnnouncementItem,
  ChipPerf,
  ChipPoint,
  CoreThemeItem,
  CryptoFundingRateItem,
  CryptoTickerRow,
  FactorBar,
  FlashNewsItem,
  HkusCompanyInfo,
  HkusIndicatorInfo,
  HkusRatingInfo,
  LimitPoolItem,
  MoneyFlowItem,
  RealtimeMoneyFlowRank,
  ResearchReportItem,
  ScopeKey,
  SecFilingItem,
  SectorItem,
  SnapshotQuote,
  SymbolItem,
  TopListItem,
} from '../types/finance'
import {
  DEMO_FLASH_NEWS,
  DEMO_LIMIT_POOL,
  DEMO_MF_RANK_IN,
  DEMO_SECTORS,
  DEMO_TOP_LIST,
  generateDemoAnnouncements,
  generateDemoBars,
  generateDemoChips,
  generateDemoCoreThemes,
  generateDemoMoneyFlow,
  generateDemoReports,
  generateDemoSnapshot,
} from './demoData'
import { daysAgoDateTime, daysAgoYYYYMMDD, formatDateYYYYMMDD, parseTradeTimestamp } from './format'
import { queryGateway } from './gateway'

export type KlineFreq = 'D' | 'W' | 'M' | '15m' | '60m'
export type AdjType = 'qfq' | 'hfq' | 'bfq'

export function hasScope(scope: ScopeKey): boolean {
  const { demoMode, keyInfo } = useAppStore.getState()
  if (demoMode) return true
  return Boolean(keyInfo?.ok && keyInfo.scopes.includes(scope))
}

function isLive(scope: ScopeKey): boolean {
  const { demoMode, keyInfo } = useAppStore.getState()
  return !demoMode && Boolean(keyInfo?.ok && keyInfo.scopes.includes(scope))
}

const num = (v: unknown, fallback = 0): number => {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

// 1. 股票基础列表（本地缓存 24 小时，搜股零延迟、省额度）
const STOCK_LIST_CACHE_KEY = 'tsgw_stock_basic_cache_v1'
export async function fetchStockCatalog(): Promise<SymbolItem[]> {
  if (!isLive('cn')) return useAppStore.getState().watchlist

  try {
    const raw = localStorage.getItem(STOCK_LIST_CACHE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as { ts: number; items: SymbolItem[] }
      if (Date.now() - parsed.ts < 24 * 3600 * 1000 && parsed.items.length > 100) {
        return parsed.items
      }
    }
  } catch {
    // ignore
  }

  const rows = await queryGateway<Record<string, unknown>>(
    'stock_basic',
    { list_status: 'L' },
    'ts_code,name,industry,cnspell',
  )
  const items: SymbolItem[] = rows.map((r) => ({
    ts_code: String(r.ts_code || ''),
    name: String(r.name || ''),
    market: 'cn',
    industry: r.industry ? String(r.industry) : undefined,
    cnspell: r.cnspell ? String(r.cnspell).toLowerCase() : undefined,
  }))
  try {
    localStorage.setItem(STOCK_LIST_CACHE_KEY, JSON.stringify({ ts: Date.now(), items }))
  } catch {
    // storage full ignore
  }
  return items
}

// 2. 获取 K 线与技术因子（自动适配 A股/港美股/加密货币 与 周期/复权）
export async function fetchKlineData(
  symbol: SymbolItem,
  freq: KlineFreq,
  adj: AdjType,
): Promise<{ bars: FactorBar[]; isDemo: boolean; apiUsed: string; paramsUsed: Record<string, string | number> }> {
  const endDate = formatDateYYYYMMDD(new Date())

  // 加密货币
  if (symbol.market === 'crypto') {
    const cFreq = freq === '15m' ? '15min' : freq === '60m' ? '60min' : freq
    const paramsUsed = { symbol: symbol.ts_code, freq: cFreq, limit: 240 }
    if (!isLive('hkus')) {
      return { bars: generateDemoBars(symbol, 180, freq), isDemo: true, apiUsed: 'crypto_kline', paramsUsed }
    }
    const rows = await queryGateway<Record<string, unknown>>('crypto_kline', paramsUsed)
    const bars: FactorBar[] = rows
      .map((r) => ({
        trade_date: String(r.trade_time || ''),
        timestamp: parseTradeTimestamp(String(r.trade_time || '')),
        open: num(r.open),
        high: num(r.high),
        low: num(r.low),
        close: num(r.close),
        volume: num(r.vol),
        turnover: num(r.amount),
      }))
      .filter((b) => b.close > 0 && Number.isFinite(b.timestamp))
      .sort((a, b) => a.timestamp - b.timestamp)
    return { bars, isDemo: false, apiUsed: 'crypto_kline', paramsUsed }
  }

  // 港美股
  if (symbol.market === 'hk' || symbol.market === 'us') {
    const startDate = daysAgoYYYYMMDD(freq === 'D' ? 360 : 1200)
    if (freq === '15m' || freq === '60m') {
      const mFreq = freq === '15m' ? '15min' : '60min'
      // hkus_mins 不传 start_date 默认只返 5 天；文档支持 15min 近 60 天、60min 近 730 天
      const minStart = daysAgoDateTime(freq === '15m' ? 50 : 120)
      const paramsUsed = { ts_code: symbol.ts_code, freq: mFreq, start_date: minStart }
      if (!isLive('hkus')) {
        return { bars: generateDemoBars(symbol, 160, freq), isDemo: true, apiUsed: 'hkus_mins', paramsUsed }
      }
      const rows = await queryGateway<Record<string, unknown>>('hkus_mins', paramsUsed)
      const bars: FactorBar[] = rows
        .map((r) => ({
          trade_date: String(r.trade_time || ''),
          timestamp: parseTradeTimestamp(String(r.trade_time || '')),
          open: num(r.open),
          high: num(r.high),
          low: num(r.low),
          close: num(r.close),
          volume: num(r.vol),
        }))
        .filter((b) => b.close > 0 && Number.isFinite(b.timestamp))
        .sort((a, b) => a.timestamp - b.timestamp)
      return { bars, isDemo: false, apiUsed: 'hkus_mins', paramsUsed }
    }

    const paramsUsed: Record<string, string | number> = {
      ts_code: symbol.ts_code,
      start_date: startDate,
      end_date: endDate,
      freq,
      ...(adj === 'qfq' ? { adj: 'qfq' } : {}),
    }
    if (!isLive('hkus')) {
      return { bars: generateDemoBars(symbol, 180, freq), isDemo: true, apiUsed: 'hkus_daily', paramsUsed }
    }
    const rows = await queryGateway<Record<string, unknown>>('hkus_daily', paramsUsed)
    const bars: FactorBar[] = rows
      .map((r) => ({
        trade_date: String(r.trade_date || ''),
        timestamp: parseTradeTimestamp(String(r.trade_date || '')),
        open: num(r.open),
        high: num(r.high),
        low: num(r.low),
        close: num(r.close),
        volume: num(r.vol),
        pct_chg: num(r.pct_chg),
      }))
      .filter((b) => b.close > 0 && Number.isFinite(b.timestamp))
      .sort((a, b) => a.timestamp - b.timestamp)
    return { bars, isDemo: false, apiUsed: 'hkus_daily', paramsUsed }
  }

  // A 股分钟线 -> realtime_mins（不传 start_date 只返最近 1 个交易日！60min 一天仅 4 根）
  if (freq === '15m' || freq === '60m') {
    const mFreq = freq === '15m' ? '15min' : '60min'
    // 网关支持最近 320 根：15min 约 20 个交易日（传 35 天前），60min 约 80 个交易日（传 120 天前）
    const minStart = daysAgoYYYYMMDD(freq === '15m' ? 35 : 120)
    const paramsUsed = { ts_code: symbol.ts_code, freq: mFreq, start_date: minStart }
    if (!isLive('cnrt')) {
      return { bars: generateDemoBars(symbol, 140, freq), isDemo: true, apiUsed: 'realtime_mins', paramsUsed }
    }
    const rows = await queryGateway<Record<string, unknown>>('realtime_mins', paramsUsed)
    const bars: FactorBar[] = rows
      .map((r) => ({
        trade_date: String(r.trade_time || ''),
        timestamp: parseTradeTimestamp(String(r.trade_time || '')),
        open: num(r.open),
        high: num(r.high),
        low: num(r.low),
        close: num(r.close),
        volume: num(r.vol),
      }))
      .filter((b) => b.close > 0 && Number.isFinite(b.timestamp))
      .sort((a, b) => a.timestamp - b.timestamp)
    return { bars, isDemo: false, apiUsed: 'realtime_mins', paramsUsed }
  }

  // A 股周线 / 月线
  if (freq === 'W' || freq === 'M') {
    const apiUsed = freq === 'W' ? 'weekly' : 'monthly'
    const startDate = daysAgoYYYYMMDD(freq === 'W' ? 1200 : 3200)
    const paramsUsed = { ts_code: symbol.ts_code, start_date: startDate, end_date: endDate }
    if (!isLive('cn')) {
      return { bars: generateDemoBars(symbol, 150, freq), isDemo: true, apiUsed, paramsUsed }
    }
    const rows = await queryGateway<Record<string, unknown>>(apiUsed, paramsUsed)
    const bars: FactorBar[] = rows
      .map((r) => ({
        trade_date: String(r.trade_date || ''),
        timestamp: parseTradeTimestamp(String(r.trade_date || '')),
        open: num(r.open),
        high: num(r.high),
        low: num(r.low),
        close: num(r.close),
        volume: num(r.vol),
        turnover: num(r.amount) * 1000,
        pct_chg: num(r.pct_chg),
      }))
      .sort((a, b) => a.timestamp - b.timestamp)
    return { bars, isDemo: false, apiUsed, paramsUsed }
  }

  // A 股日线：优先用 stk_factor_pro（直接包含前/后/不复权价格 + 261项专业因子）
  const startDate = daysAgoYYYYMMDD(320)
  const paramsUsed = { ts_code: symbol.ts_code, start_date: startDate, end_date: endDate }
  if (!isLive('cn')) {
    return { bars: generateDemoBars(symbol, 180, 'D'), isDemo: true, apiUsed: 'stk_factor_pro', paramsUsed }
  }

  const sfx = adj === 'qfq' ? '_qfq' : adj === 'hfq' ? '_hfq' : ''
  const factorSfx = adj === 'qfq' ? 'qfq' : adj === 'hfq' ? 'hfq' : 'bfq'
  const fields = [
    'ts_code',
    'trade_date',
    `open${sfx}`,
    `high${sfx}`,
    `low${sfx}`,
    `close${sfx}`,
    'vol',
    'amount',
    'pct_chg',
    'turnover_rate',
    `macd_dif_${factorSfx}`,
    `macd_dea_${factorSfx}`,
    `macd_${factorSfx}`,
    `kdj_k_${factorSfx}`,
    `kdj_d_${factorSfx}`,
    `kdj_${factorSfx}`,
    `rsi_${factorSfx}_6`,
    `rsi_${factorSfx}_12`,
    `rsi_${factorSfx}_24`,
    `cci_${factorSfx}`,
    `boll_upper_${factorSfx}`,
    `boll_mid_${factorSfx}`,
    `boll_lower_${factorSfx}`,
  ].join(',')

  let rows: Record<string, unknown>[] = []
  let apiUsed = 'stk_factor_pro'
  try {
    rows = await queryGateway<Record<string, unknown>>('stk_factor_pro', paramsUsed, fields)
  } catch {
    // 某些 ETF 或新股可能不在 stk_factor_pro 中，平滑回退到 daily
    apiUsed = 'daily'
    rows = await queryGateway<Record<string, unknown>>('daily', paramsUsed)
  }

  const bars: FactorBar[] = rows
    .map((r) => {
      const open = num(r[`open${sfx}`] ?? r.open)
      const high = num(r[`high${sfx}`] ?? r.high)
      const low = num(r[`low${sfx}`] ?? r.low)
      const close = num(r[`close${sfx}`] ?? r.close)
      return {
        trade_date: String(r.trade_date || ''),
        timestamp: parseTradeTimestamp(String(r.trade_date || '')),
        open,
        high,
        low,
        close,
        volume: num(r.vol),
        turnover: num(r.amount) * 1000,
        pct_chg: num(r.pct_chg),
        turnover_rate: r.turnover_rate != null ? num(r.turnover_rate) : undefined,
        macd_dif: r[`macd_dif_${factorSfx}`] != null ? num(r[`macd_dif_${factorSfx}`]) : undefined,
        macd_dea: r[`macd_dea_${factorSfx}`] != null ? num(r[`macd_dea_${factorSfx}`]) : undefined,
        macd: r[`macd_${factorSfx}`] != null ? num(r[`macd_${factorSfx}`]) : undefined,
        kdj_k: r[`kdj_k_${factorSfx}`] != null ? num(r[`kdj_k_${factorSfx}`]) : undefined,
        kdj_d: r[`kdj_d_${factorSfx}`] != null ? num(r[`kdj_d_${factorSfx}`]) : undefined,
        kdj_j: r[`kdj_${factorSfx}`] != null ? num(r[`kdj_${factorSfx}`]) : undefined,
        rsi_6: r[`rsi_${factorSfx}_6`] != null ? num(r[`rsi_${factorSfx}_6`]) : undefined,
        rsi_12: r[`rsi_${factorSfx}_12`] != null ? num(r[`rsi_${factorSfx}_12`]) : undefined,
        rsi_24: r[`rsi_${factorSfx}_24`] != null ? num(r[`rsi_${factorSfx}_24`]) : undefined,
        cci: r[`cci_${factorSfx}`] != null ? num(r[`cci_${factorSfx}`]) : undefined,
        boll_upper: r[`boll_upper_${factorSfx}`] != null ? num(r[`boll_upper_${factorSfx}`]) : undefined,
        boll_mid: r[`boll_mid_${factorSfx}`] != null ? num(r[`boll_mid_${factorSfx}`]) : undefined,
        boll_lower: r[`boll_lower_${factorSfx}`] != null ? num(r[`boll_lower_${factorSfx}`]) : undefined,
      }
    })
    .filter((b) => b.close > 0)
    .sort((a, b) => a.timestamp - b.timestamp)

  // 前端顺便补算九转计数（零额外接口消耗！如果未来需要也可单独拉 stk_nineturn）
  let up = 0
  let down = 0
  for (let i = 4; i < bars.length; i++) {
    if (bars[i].close > bars[i - 4].close) {
      up++
      down = 0
      bars[i].up_count = up
      if (up === 9) {
        bars[i].nine_up_turn = '+9'
        up = 0
      }
    } else if (bars[i].close < bars[i - 4].close) {
      down++
      up = 0
      bars[i].down_count = down
      if (down === 9) {
        bars[i].nine_down_turn = '-9'
        down = 0
      }
    } else {
      up = 0
      down = 0
    }
  }

  return { bars, isDemo: false, apiUsed, paramsUsed }
}

// 3. 获取顶部行情快照（智能降级：有实时用实时+五档，无实时用 daily_basic）
export async function fetchQuoteSnapshot(symbol: SymbolItem, fallbackBars?: FactorBar[]): Promise<SnapshotQuote> {
  if (symbol.market === 'crypto') {
    if (!isLive('hkus')) {
      return generateDemoSnapshot(symbol, fallbackBars ?? generateDemoBars(symbol, 60))
    }
    const rows = await queryGateway<Record<string, unknown>>('crypto_ticker', { symbol: symbol.ts_code })
    const r = rows[0]
    if (!r) return generateDemoSnapshot(symbol, fallbackBars ?? generateDemoBars(symbol, 60))
    const price = num(r.price)
    const open = num(r.open_24h, price)
    const change = price - open
    const bidP = num(r.bid)
    const askP = num(r.ask)
    return {
      ts_code: symbol.ts_code,
      name: symbol.name,
      price,
      pre_close: open,
      open,
      high: num(r.high_24h, price),
      low: num(r.low_24h, price),
      change,
      pct_chg: open ? (change / open) * 100 : 0,
      vol: num(r.vol_24h),
      amount: num(r.amount_24h),
      trade_time: String(r.trade_time || ''),
      isRealtime: true,
      bids: bidP > 0 ? [{ price: bidP, vol: Math.round(num(r.vol_24h) / 100) || 1 }] : undefined,
      asks: askP > 0 ? [{ price: askP, vol: Math.round(num(r.vol_24h) / 100) || 1 }] : undefined,
    }
  }

  if (symbol.market === 'hk' || symbol.market === 'us') {
    if (!isLive('hkus')) {
      return generateDemoSnapshot(symbol, fallbackBars ?? generateDemoBars(symbol, 60))
    }
    const rows = await queryGateway<Record<string, unknown>>('hkus_quote', { ts_code: symbol.ts_code })
    const r = rows[0]
    if (!r) return generateDemoSnapshot(symbol, fallbackBars ?? generateDemoBars(symbol, 60))
    return {
      ts_code: symbol.ts_code,
      name: String(r.name || symbol.name),
      price: num(r.price),
      pre_close: num(r.pre_close),
      open: num(r.open),
      high: num(r.high),
      low: num(r.low),
      change: num(r.change),
      pct_chg: num(r.pct_chg),
      vol: num(r.vol),
      amount: num(r.vol) * num(r.price),
      pe_ttm: r.pe_ttm != null ? num(r.pe_ttm) : undefined,
      pb: r.pb != null ? num(r.pb) : undefined,
      total_mv: r.market_cap != null ? num(r.market_cap) / 1e8 : undefined,
      trade_time: String(r.quote_time || ''),
      isRealtime: true,
    }
  }

  // A 股：优先实时行情 realtime_quote（带五档盘口）
  if (isLive('cnrt')) {
    try {
      const rows = await queryGateway<Record<string, unknown>>('realtime_quote', { ts_code: symbol.ts_code })
      const r = rows[0]
      if (r && num(r.price) > 0) {
        const bids = [1, 2, 3, 4, 5]
          .map((i) => ({ price: num(r[`bid_price${i}`]), vol: num(r[`bid_vol${i}`]) }))
          .filter((b) => b.price > 0)
        const asks = [1, 2, 3, 4, 5]
          .map((i) => ({ price: num(r[`ask_price${i}`]), vol: num(r[`ask_vol${i}`]) }))
          .filter((a) => a.price > 0)
        return {
          ts_code: symbol.ts_code,
          name: String(r.name || symbol.name),
          price: num(r.price),
          pre_close: num(r.pre_close),
          open: num(r.open),
          high: num(r.high),
          low: num(r.low),
          change: num(r.change),
          pct_chg: num(r.pct_chg),
          vol: num(r.vol),
          amount: num(r.amount),
          turnover_rate: r.turnover_rate != null ? num(r.turnover_rate) : undefined,
          volume_ratio: r.volume_ratio != null ? num(r.volume_ratio) : undefined,
          pe_ttm: r.pe_ttm != null ? num(r.pe_ttm) : undefined,
          pb: r.pb != null ? num(r.pb) : undefined,
          total_mv: r.total_mv != null ? num(r.total_mv) : undefined,
          circ_mv: r.float_mv != null ? num(r.float_mv) : undefined,
          trade_time: String(r.trade_time || ''),
          isRealtime: true,
          bids,
          asks,
        }
      }
    } catch {
      // fall through to daily_basic
    }
  }

  // 降级方案：使用 daily_basic + K线最后一根
  if (isLive('cn')) {
    const start = daysAgoYYYYMMDD(20)
    const rows = await queryGateway<Record<string, unknown>>('daily_basic', {
      ts_code: symbol.ts_code,
      start_date: start,
      end_date: formatDateYYYYMMDD(new Date()),
    })
    const latest = rows[0]
    const lastBar = fallbackBars?.[fallbackBars.length - 1]
    const prevBar = fallbackBars?.[fallbackBars.length - 2]
    const price = num(latest?.close, lastBar?.close ?? 0)
    const preClose = prevBar?.close ?? price
    return {
      ts_code: symbol.ts_code,
      name: symbol.name,
      price,
      pre_close: preClose,
      open: lastBar?.open ?? price,
      high: lastBar?.high ?? price,
      low: lastBar?.low ?? price,
      change: Number((price - preClose).toFixed(2)),
      pct_chg: lastBar?.pct_chg ?? 0,
      vol: lastBar?.volume ?? 0,
      amount: lastBar?.turnover ?? 0,
      turnover_rate: latest?.turnover_rate != null ? num(latest.turnover_rate) : undefined,
      volume_ratio: latest?.volume_ratio != null ? num(latest.volume_ratio) : undefined,
      pe_ttm: latest?.pe_ttm != null ? num(latest.pe_ttm) : undefined,
      pb: latest?.pb != null ? num(latest.pb) : undefined,
      total_mv: latest?.total_mv != null ? num(latest.total_mv) / 1e4 : undefined,
      circ_mv: latest?.circ_mv != null ? num(latest.circ_mv) / 1e4 : undefined,
      trade_time: latest?.trade_date ? `收盘 ${latest.trade_date}` : '日线收盘',
      isRealtime: false,
    }
  }

  return generateDemoSnapshot(symbol, fallbackBars ?? generateDemoBars(symbol, 60))
}

// 4. 筹码分布与胜率（仅 A 股；实盘模式绝不伪造假数据）
export async function fetchChipDistribution(
  symbol: SymbolItem,
  bars: FactorBar[],
): Promise<{ perf: ChipPerf; chips: ChipPoint[]; isDemo: boolean } | null> {
  if (symbol.market !== 'cn') return null
  const { demoMode } = useAppStore.getState()
  if (demoMode) {
    return { ...generateDemoChips(symbol, bars), isDemo: true }
  }
  if (!isLive('cn')) return null

  const start = daysAgoYYYYMMDD(20)
  const end = formatDateYYYYMMDD(new Date())
  const perfRows = await queryGateway<Record<string, unknown>>('cyq_perf', {
    ts_code: symbol.ts_code,
    start_date: start,
    end_date: end,
  })
  const latestPerf = perfRows[0]
  if (!latestPerf) return null

  const latestDate = String(latestPerf.trade_date)
  const chipRows = await queryGateway<Record<string, unknown>>('cyq_chips', {
    ts_code: symbol.ts_code,
    trade_date: latestDate,
  })
  return {
    perf: {
      trade_date: latestDate,
      his_low: num(latestPerf.his_low),
      his_high: num(latestPerf.his_high),
      cost_5pct: num(latestPerf.cost_5pct),
      cost_15pct: num(latestPerf.cost_15pct),
      cost_50pct: num(latestPerf.cost_50pct),
      cost_85pct: num(latestPerf.cost_85pct),
      cost_95pct: num(latestPerf.cost_95pct),
      weight_avg: num(latestPerf.weight_avg),
      winner_rate: num(latestPerf.winner_rate),
    },
    chips: chipRows
      .map((r) => ({
        trade_date: String(r.trade_date),
        price: num(r.price),
        percent: num(r.percent),
      }))
      .sort((a, b) => a.price - b.price),
    isDemo: false,
  }
}

// 5. 个股资金流向（仅 A 股；实盘模式绝不伪造假数据）
export async function fetchStockMoneyFlow(
  symbol: SymbolItem,
  bars: FactorBar[],
): Promise<{ items: MoneyFlowItem[]; isDemo: boolean }> {
  if (symbol.market !== 'cn') return { items: [], isDemo: false }
  const { demoMode } = useAppStore.getState()
  if (demoMode) {
    return { items: generateDemoMoneyFlow(symbol, bars), isDemo: true }
  }
  if (!isLive('cn')) return { items: [], isDemo: false }

  const rows = await queryGateway<Record<string, unknown>>('moneyflow', {
    ts_code: symbol.ts_code,
    start_date: daysAgoYYYYMMDD(60),
    end_date: formatDateYYYYMMDD(new Date()),
  })
  const items: MoneyFlowItem[] = rows
    .map((r) => ({
      trade_date: String(r.trade_date),
      net_mf_amount: num(r.net_mf_amount),
      buy_elg_amount: num(r.buy_elg_amount),
      sell_elg_amount: num(r.sell_elg_amount),
      buy_lg_amount: num(r.buy_lg_amount),
      sell_lg_amount: num(r.sell_lg_amount),
      buy_md_amount: num(r.buy_md_amount),
      sell_md_amount: num(r.sell_md_amount),
      buy_sm_amount: num(r.buy_sm_amount),
      sell_sm_amount: num(r.sell_sm_amount),
    }))
    .sort((a, b) => a.trade_date.localeCompare(b.trade_date))
  return { items, isDemo: false }
}

// 6. A股个股题材 / 公告 / 研报（实盘模式绝不回退模拟数据）
export async function fetchStockContext(symbol: SymbolItem): Promise<{
  themes: CoreThemeItem[]
  announcements: AnnouncementItem[]
  reports: ResearchReportItem[]
  isDemoThemes: boolean
  isDemoInfo: boolean
}> {
  if (symbol.market !== 'cn') {
    return { themes: [], announcements: [], reports: [], isDemoThemes: false, isDemoInfo: false }
  }
  const { demoMode } = useAppStore.getState()
  if (demoMode) {
    return {
      themes: generateDemoCoreThemes(symbol),
      announcements: generateDemoAnnouncements(symbol),
      reports: generateDemoReports(symbol),
      isDemoThemes: true,
      isDemoInfo: true,
    }
  }

  let themes: CoreThemeItem[] = []
  if (isLive('em')) {
    try {
      const rows = await queryGateway<Record<string, unknown>>('em_core_theme', { ts_code: symbol.ts_code })
      themes = rows.slice(0, 6).map((r) => ({
        category: String(r.category || '题材'),
        keyword: String(r.keyword || ''),
        content: String(r.content || ''),
        is_key: num(r.is_key),
      }))
    } catch {
      themes = []
    }
  }

  let announcements: AnnouncementItem[] = []
  let reports: ResearchReportItem[] = []
  if (isLive('info')) {
    try {
      const [annRows, repRows] = await Promise.all([
        queryGateway<Record<string, unknown>>('info_announcement', {
          ts_code: symbol.ts_code,
          start_date: daysAgoYYYYMMDD(60),
          limit: 12,
        }),
        queryGateway<Record<string, unknown>>('info_research_report', {
          ts_code: symbol.ts_code,
          report_type: 'stock',
          start_date: daysAgoYYYYMMDD(120),
          limit: 10,
        }),
      ])
      announcements = annRows.map((r) => ({
        ann_date: String(r.ann_date || ''),
        ts_code: String(r.ts_code || symbol.ts_code),
        name: String(r.name || symbol.name),
        title: String(r.title || ''),
        url: String(r.url || '#'),
      }))
      reports = repRows.map((r) => ({
        publish_date: String(r.publish_date || ''),
        title: String(r.title || ''),
        org: String(r.org || ''),
        rating: String(r.rating || '—'),
        eps_fy1: r.eps_fy1 != null ? num(r.eps_fy1) : undefined,
        pe_fy1: r.pe_fy1 != null ? num(r.pe_fy1) : undefined,
        url: r.url ? String(r.url) : undefined,
        pdf_url: r.pdf_url ? String(r.pdf_url) : undefined,
      }))
    } catch {
      // keep empty
    }
  }

  return { themes, announcements, reports, isDemoThemes: false, isDemoInfo: false }
}

// 6B. 加密货币专属真实数据（永续合约资金费率历史 + 热门币种实时行情榜）
export async function fetchCryptoAnalytics(symbol: SymbolItem): Promise<{
  fundingHistory: CryptoFundingRateItem[]
  tickers: CryptoTickerRow[]
  isDemo: boolean
}> {
  const { demoMode } = useAppStore.getState()
  const baseCoin = symbol.ts_code.split('-')[0] || 'BTC'

  if (demoMode) {
    const now = Date.now()
    const fundingHistory: CryptoFundingRateItem[] = Array.from({ length: 30 }, (_, i) => {
      const t = new Date(now - (29 - i) * 8 * 3600 * 1000)
      const rate = Number(((Math.sin(i * 0.45) * 0.00018 + 0.00006)).toFixed(6))
      return {
        symbol: `${baseCoin}-USDT-SWAP`,
        funding_time: `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')} ${String(t.getHours()).padStart(2, '0')}:00:00`,
        funding_rate: rate,
      }
    })
    const tickers: CryptoTickerRow[] = [
      { symbol: 'BTC-USDT', price: 94280, open_24h: 95720, high_24h: 96803, low_24h: 93582, pct_chg: -1.51, vol_24h: 18420, amount_24h: 17.4e8, bid: 94279, ask: 94281, trade_time: '演示实时' },
      { symbol: 'ETH-USDT', price: 3425.6, open_24h: 3360.0, high_24h: 3490.2, low_24h: 3318.5, pct_chg: 1.95, vol_24h: 286400, amount_24h: 9.8e8, bid: 3425.4, ask: 3425.8, trade_time: '演示实时' },
      { symbol: 'SOL-USDT', price: 218.4, open_24h: 209.1, high_24h: 224.8, low_24h: 205.6, pct_chg: 4.45, vol_24h: 3120000, amount_24h: 6.8e8, bid: 218.3, ask: 218.5, trade_time: '演示实时' },
      { symbol: 'BNB-USDT', price: 662.5, open_24h: 658.2, high_24h: 671.0, low_24h: 652.4, pct_chg: 0.65, vol_24h: 412000, amount_24h: 2.7e8, bid: 662.4, ask: 662.6, trade_time: '演示实时' },
      { symbol: 'XRP-USDT', price: 1.842, open_24h: 1.795, high_24h: 1.889, low_24h: 1.762, pct_chg: 2.62, vol_24h: 182000000, amount_24h: 3.3e8, bid: 1.841, ask: 1.843, trade_time: '演示实时' },
    ]
    return { fundingHistory, tickers, isDemo: true }
  }

  if (!isLive('hkus')) return { fundingHistory: [], tickers: [], isDemo: false }

  const [frRes, tkRes] = await Promise.allSettled([
    queryGateway<Record<string, unknown>>('crypto_funding_rate', { symbol: baseCoin, history: '1' }),
    queryGateway<Record<string, unknown>>('crypto_ticker', { quote: 'USDT', inst_type: 'SPOT' }),
  ])

  const fundingHistory: CryptoFundingRateItem[] =
    frRes.status === 'fulfilled'
      ? frRes.value
          .map((r) => ({
            symbol: String(r.symbol || `${baseCoin}-USDT-SWAP`),
            funding_time: String(r.funding_time || ''),
            funding_rate: num(r.funding_rate),
            next_funding_time: r.next_funding_time ? String(r.next_funding_time) : undefined,
          }))
          .sort((a, b) => a.funding_time.localeCompare(b.funding_time))
      : []

  const tickers: CryptoTickerRow[] =
    tkRes.status === 'fulfilled'
      ? tkRes.value
          .map((r) => {
            const price = num(r.price)
            const open = num(r.open_24h, price)
            const pct = open > 0 ? ((price - open) / open) * 100 : num(r.pct_chg_bj)
            return {
              symbol: String(r.symbol || ''),
              price,
              open_24h: open,
              high_24h: num(r.high_24h, price),
              low_24h: num(r.low_24h, price),
              pct_chg: pct,
              vol_24h: num(r.vol_24h),
              amount_24h: num(r.amount_24h),
              bid: num(r.bid, price),
              ask: num(r.ask, price),
              trade_time: String(r.trade_time || ''),
            }
          })
          .sort((a, b) => b.amount_24h - a.amount_24h)
          .slice(0, 12)
      : []

  return { fundingHistory, tickers, isDemo: false }
}

// 6C. 港美股专属真实数据（公司概况 + 估值财务指标 + 分析师评级 + 港股公告 / 美股SEC文件）
export async function fetchHkusAnalytics(symbol: SymbolItem): Promise<{
  company: HkusCompanyInfo | null
  indicator: HkusIndicatorInfo | null
  rating: HkusRatingInfo | null
  hkAnnouncements: AnnouncementItem[]
  secFilings: SecFilingItem[]
  isDemo: boolean
}> {
  const { demoMode } = useAppStore.getState()
  if (demoMode) {
    return {
      company: {
        ts_code: symbol.ts_code,
        name: symbol.name,
        long_name: symbol.name,
        exchange: symbol.market === 'hk' ? 'HKEX' : 'NASDAQ',
        currency: symbol.market === 'hk' ? 'HKD' : 'USD',
        sector: 'Technology',
        industry: symbol.industry || 'Global Equity',
        country: symbol.market === 'hk' ? 'Hong Kong' : 'United States',
        website: '',
        employees: 120000,
        business_summary: `演示模式概况：切换实盘 Key 后将实时调用 hkus_company、hkus_indicator、hkus_rating 及 ${symbol.market === 'hk' ? 'info_hk_announcement' : 'info_sec_filing'} 获取真实基本面与披露文件。`,
      },
      indicator: {
        ts_code: symbol.ts_code,
        pe_ttm: 32.4,
        pe_fwd: 28.1,
        pb: 14.6,
        ps_ttm: 9.8,
        roe: 0.42,
        gross_margin: 0.56,
        profit_margin: 0.28,
        revenue_growth: 0.145,
        earnings_growth: 0.182,
        dividend_yield: 0.005,
        target_low: 195,
        target_mean: 248,
        target_high: 290,
        recommend: 'buy',
        analyst_count: 38,
      },
      rating: { period: '0m', strong_buy: 14, buy: 18, hold: 5, sell: 1, strong_sell: 0 },
      hkAnnouncements: [],
      secFilings: [],
      isDemo: true,
    }
  }

  let company: HkusCompanyInfo | null = null
  let indicator: HkusIndicatorInfo | null = null
  let rating: HkusRatingInfo | null = null
  let hkAnnouncements: AnnouncementItem[] = []
  let secFilings: SecFilingItem[] = []

  if (isLive('hkus')) {
    const [compRes, indRes, ratRes] = await Promise.allSettled([
      queryGateway<Record<string, unknown>>('hkus_company', { ts_code: symbol.ts_code }),
      queryGateway<Record<string, unknown>>('hkus_indicator', { ts_code: symbol.ts_code }),
      queryGateway<Record<string, unknown>>('hkus_rating', { ts_code: symbol.ts_code }),
    ])

    if (compRes.status === 'fulfilled' && compRes.value[0]) {
      const r = compRes.value[0]
      company = {
        ts_code: String(r.ts_code || symbol.ts_code),
        name: String(r.name || symbol.name),
        long_name: String(r.long_name || r.name || symbol.name),
        exchange: String(r.exchange || ''),
        currency: String(r.currency || ''),
        sector: String(r.sector || ''),
        industry: String(r.industry || ''),
        country: String(r.country || ''),
        website: String(r.website || ''),
        employees: r.employees != null ? num(r.employees) : undefined,
        business_summary: String(r.business_summary || ''),
      }
    }

    if (indRes.status === 'fulfilled' && indRes.value[0]) {
      const r = indRes.value[0]
      const optNum = (v: unknown) => (v != null && Number.isFinite(Number(v)) ? Number(v) : undefined)
      indicator = {
        ts_code: String(r.ts_code || symbol.ts_code),
        market_cap: optNum(r.market_cap),
        pe_ttm: optNum(r.pe_ttm),
        pe_fwd: optNum(r.pe_fwd),
        pb: optNum(r.pb),
        ps_ttm: optNum(r.ps_ttm),
        roe: optNum(r.roe),
        gross_margin: optNum(r.gross_margin),
        profit_margin: optNum(r.profit_margin),
        revenue_growth: optNum(r.revenue_growth),
        earnings_growth: optNum(r.earnings_growth),
        dividend_yield: optNum(r.dividend_yield),
        target_low: optNum(r.target_low),
        target_mean: optNum(r.target_mean),
        target_high: optNum(r.target_high),
        recommend: r.recommend ? String(r.recommend) : undefined,
        analyst_count: optNum(r.analyst_count),
        next_earnings_date: r.next_earnings_date ? String(r.next_earnings_date) : undefined,
      }
    }

    if (ratRes.status === 'fulfilled' && ratRes.value[0]) {
      const r = ratRes.value[0]
      rating = {
        period: String(r.period || '0m'),
        strong_buy: num(r.strong_buy),
        buy: num(r.buy),
        hold: num(r.hold),
        sell: num(r.sell),
        strong_sell: num(r.strong_sell),
      }
    }
  }

  if (isLive('info')) {
    try {
      if (symbol.market === 'hk') {
        const rows = await queryGateway<Record<string, unknown>>('info_hk_announcement', {
          ts_code: symbol.ts_code,
          limit: 10,
        })
        hkAnnouncements = rows.map((r) => ({
          ann_date: String(r.ann_date || ''),
          ts_code: String(r.ts_code || symbol.ts_code),
          name: String(r.name || symbol.name),
          title: String(r.title || ''),
          url: String(r.url || '#'),
        }))
      } else if (symbol.market === 'us') {
        const rows = await queryGateway<Record<string, unknown>>('info_sec_filing', {
          ts_code: symbol.ts_code,
          limit: 10,
        })
        secFilings = rows.map((r) => ({
          form: String(r.form || ''),
          filing_date: String(r.filing_date || ''),
          report_date: r.report_date ? String(r.report_date) : undefined,
          description: String(r.description || r.form || ''),
          url: String(r.url || '#'),
        }))
      }
    } catch {
      // keep empty
    }
  }

  return { company, indicator, rating, hkAnnouncements, secFilings, isDemo: false }
}

// 7. 市场全景（行业/概念板块热力 + 主力资金流排行）
export async function fetchMarketOverview(sectorType: 'industry' | 'concept'): Promise<{
  sectors: SectorItem[]
  moneyFlowRank: RealtimeMoneyFlowRank[]
  isDemo: boolean
}> {
  if (!isLive('cnrt')) {
    return { sectors: DEMO_SECTORS, moneyFlowRank: DEMO_MF_RANK_IN, isDemo: true }
  }
  const [secRows, mfRows] = await Promise.all([
    queryGateway<Record<string, unknown>>('realtime_sector', { sector_type: sectorType }),
    queryGateway<Record<string, unknown>>('realtime_moneyflow', { limit: 20, order: 'desc' }),
  ])
  const sectors: SectorItem[] = secRows.slice(0, 32).map((r) => ({
    sector_code: String(r.sector_code || ''),
    name: String(r.name || ''),
    sector_type: String(r.sector_type || sectorType),
    stock_count: num(r.stock_count),
    pct_chg: num(r.pct_chg),
    amount: num(r.amount),
    lead_stock: String(r.lead_stock || '—'),
    lead_ts_code: String(r.lead_ts_code || ''),
    lead_pct_chg: num(r.lead_pct_chg),
  }))
  const moneyFlowRank: RealtimeMoneyFlowRank[] = mfRows.map((r) => ({
    ts_code: String(r.ts_code || ''),
    name: String(r.name || ''),
    price: num(r.price),
    pct_chg: num(r.pct_chg),
    amount: num(r.amount),
    main_net_inflow: num(r.main_net_inflow),
    main_net_pct: num(r.main_net_pct),
  }))
  return { sectors, moneyFlowRank, isDemo: false }
}

// 8. 打板股池与龙虎榜（em_limit_pool + em_top_list）
export async function fetchLimitAndLhb(pool: 'zt' | 'dt' | 'zb' | 'strong'): Promise<{
  limitPool: LimitPoolItem[]
  topList: TopListItem[]
  isDemo: boolean
}> {
  if (!isLive('em')) {
    return { limitPool: DEMO_LIMIT_POOL, topList: DEMO_TOP_LIST, isDemo: true }
  }
  const [poolRows, lhbRows] = await Promise.all([
    queryGateway<Record<string, unknown>>('em_limit_pool', { pool }),
    queryGateway<Record<string, unknown>>('em_top_list', { start_date: daysAgoYYYYMMDD(7), limit: 60 }),
  ])
  const limitPool: LimitPoolItem[] = poolRows.map((r) => ({
    trade_date: String(r.trade_date || ''),
    pool: String(r.pool || pool),
    ts_code: String(r.ts_code || ''),
    name: String(r.name || ''),
    price: num(r.price),
    pct_chg: num(r.pct_chg),
    amount: num(r.amount),
    float_mv: num(r.float_mv),
    turnover_rate: num(r.turnover_rate),
    industry: String(r.industry || '—'),
    first_time: String(r.first_time || '—'),
    last_time: String(r.last_time || '—'),
    seal_amount: num(r.seal_amount),
    open_times: num(r.open_times),
    limit_times: num(r.limit_times, 1),
    limit_stat: String(r.limit_stat || ''),
  }))
  const topList: TopListItem[] = lhbRows.slice(0, 40).map((r) => ({
    trade_date: String(r.trade_date || ''),
    ts_code: String(r.ts_code || ''),
    name: String(r.name || ''),
    close: num(r.close),
    pct_chg: num(r.pct_chg),
    turnover_rate: num(r.turnover_rate),
    lhb_buy: num(r.lhb_buy),
    lhb_sell: num(r.lhb_sell),
    lhb_net: num(r.lhb_net),
    lhb_amount: num(r.lhb_amount),
    reason: String(r.reason || ''),
  }))
  return { limitPool, topList, isDemo: false }
}

// 9. 7×24 财经快讯（info_flash_news）
export async function fetchFlashNews(keyword = ''): Promise<{ items: FlashNewsItem[]; isDemo: boolean }> {
  if (!isLive('info')) {
    const filtered = keyword
      ? DEMO_FLASH_NEWS.filter((n) => n.title.includes(keyword) || n.content.includes(keyword))
      : DEMO_FLASH_NEWS
    return { items: filtered, isDemo: true }
  }
  const rows = await queryGateway<Record<string, unknown>>('info_flash_news', {
    src: 'sina',
    keyword: keyword || undefined,
    limit: 50,
  })
  return {
    items: rows.map((r) => ({
      datetime: String(r.datetime || ''),
      title: String(r.title || ''),
      content: String(r.content || ''),
      tags: String(r.tags || ''),
      src: String(r.src || 'sina'),
    })),
    isDemo: false,
  }
}
