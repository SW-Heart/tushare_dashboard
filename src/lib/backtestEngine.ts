import { PUBLIC_GATEWAY_ORIGIN } from './gateway'
import type { FactorBar, SymbolItem } from '../types/finance'

export type StrategyId = 'ma_cross' | 'macd_cross' | 'nine_turn' | 'rsi_reversion' | 'boll_reversion'

export interface StrategyConfig {
  id: StrategyId
  params: Record<string, number>
  feeRate: number // 单边费率，如 0.001 表示 0.1%
}

export interface StrategyMeta {
  id: StrategyId
  name: string
  shortDesc: string
  ruleSummary: string
  paramDefs: Array<{
    key: string
    label: string
    min: number
    max: number
    step: number
    defaultVal: number
  }>
}

export const STRATEGIES: StrategyMeta[] = [
  {
    id: 'ma_cross',
    name: '双均线金叉死叉',
    shortDesc: '趋势跟踪',
    ruleSummary: '短期均线上穿长期均线买入，下穿卖出',
    paramDefs: [
      { key: 'short', label: '短均线', min: 2, max: 30, step: 1, defaultVal: 5 },
      { key: 'long', label: '长均线', min: 5, max: 120, step: 1, defaultVal: 20 },
    ],
  },
  {
    id: 'macd_cross',
    name: 'MACD 动能金叉',
    shortDesc: '动量波段',
    ruleSummary: 'DIF 上穿 DEA 金叉买入，下穿死叉卖出',
    paramDefs: [
      { key: 'fast', label: '快线 EMA', min: 4, max: 30, step: 1, defaultVal: 12 },
      { key: 'slow', label: '慢线 EMA', min: 10, max: 60, step: 1, defaultVal: 26 },
      { key: 'signal', label: '信号 DEA', min: 3, max: 20, step: 1, defaultVal: 9 },
    ],
  },
  {
    id: 'nine_turn',
    name: '神奇九转反转',
    shortDesc: '特色结构',
    ruleSummary: '出现低9（-9）结构买入，出现高9（+9）或满持仓天数卖出',
    paramDefs: [
      { key: 'maxHold', label: '最长持仓(根)', min: 3, max: 40, step: 1, defaultVal: 12 },
    ],
  },
  {
    id: 'rsi_reversion',
    name: 'RSI 超卖均值回归',
    shortDesc: '抄底逃顶',
    ruleSummary: 'RSI 跌破超卖线买入，突破超买线止盈卖出',
    paramDefs: [
      { key: 'period', label: 'RSI 周期', min: 4, max: 30, step: 1, defaultVal: 12 },
      { key: 'oversold', label: '超卖买点', min: 10, max: 45, step: 1, defaultVal: 30 },
      { key: 'overbought', label: '超买卖点', min: 55, max: 90, step: 1, defaultVal: 70 },
    ],
  },
  {
    id: 'boll_reversion',
    name: '布林带通道反转',
    shortDesc: '区间震荡',
    ruleSummary: '收盘跌破布林下轨买入，突破布林上轨卖出',
    paramDefs: [
      { key: 'period', label: '周期 N', min: 10, max: 60, step: 1, defaultVal: 20 },
      { key: 'mult', label: '标准差倍数', min: 1, max: 3, step: 0.2, defaultVal: 2 },
    ],
  },
]

export function getDefaultParams(id: StrategyId): Record<string, number> {
  const meta = STRATEGIES.find((s) => s.id === id) ?? STRATEGIES[0]
  return Object.fromEntries(meta.paramDefs.map((p) => [p.key, p.defaultVal]))
}

export interface BacktestTrade {
  entryDate: string
  entryPrice: number
  entryTimestamp: number
  exitDate: string
  exitPrice: number
  exitTimestamp: number
  returnPct: number
  holdingBars: number
  isOpen?: boolean
}

export interface EquityPoint {
  date: string
  strategy: number
  benchmark: number
}

export interface BacktestSignal {
  timestamp: number
  side: 'BUY' | 'SELL'
  price: number
}

export interface BacktestResult {
  trades: BacktestTrade[]
  signals: BacktestSignal[]
  equityCurve: EquityPoint[]
  metrics: {
    totalReturn: number
    benchmarkReturn: number
    excessReturn: number
    winRate: number
    maxDrawdown: number
    profitFactor: number
    tradeCount: number
    avgHoldingBars: number
  }
}

function calcSMA(closes: number[], period: number): Array<number | null> {
  const res: Array<number | null> = new Array(closes.length).fill(null)
  let sum = 0
  for (let i = 0; i < closes.length; i++) {
    sum += closes[i]
    if (i >= period) sum -= closes[i - period]
    if (i >= period - 1) res[i] = sum / period
  }
  return res
}

function calcEMA(values: number[], period: number): number[] {
  const k = 2 / (period + 1)
  const out: number[] = []
  let prev = values[0] ?? 0
  for (let i = 0; i < values.length; i++) {
    prev = i === 0 ? values[i] : values[i] * k + prev * (1 - k)
    out.push(prev)
  }
  return out
}

function calcRSI(closes: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(closes.length).fill(null)
  let avgGain = 0
  let avgLoss = 0
  for (let i = 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1]
    const gain = diff > 0 ? diff : 0
    const loss = diff < 0 ? -diff : 0
    if (i <= period) {
      avgGain += gain
      avgLoss += loss
      if (i === period) {
        avgGain /= period
        avgLoss /= period
        const rs = avgLoss === 0 ? 100 : avgGain / avgLoss
        out[i] = 100 - 100 / (1 + rs)
      }
    } else {
      avgGain = (avgGain * (period - 1) + gain) / period
      avgLoss = (avgLoss * (period - 1) + loss) / period
      const rs = avgLoss === 0 ? 100 : avgGain / avgLoss
      out[i] = 100 - 100 / (1 + rs)
    }
  }
  return out
}

export function runBacktest(bars: FactorBar[], config: StrategyConfig): BacktestResult {
  if (bars.length < 15) {
    return {
      trades: [],
      signals: [],
      equityCurve: [],
      metrics: {
        totalReturn: 0,
        benchmarkReturn: 0,
        excessReturn: 0,
        winRate: 0,
        maxDrawdown: 0,
        profitFactor: 0,
        tradeCount: 0,
        avgHoldingBars: 0,
      },
    }
  }

  const closes = bars.map((b) => b.close)
  const n = bars.length
  const buyFlags = new Array<boolean>(n).fill(false)
  const sellFlags = new Array<boolean>(n).fill(false)

  if (config.id === 'ma_cross') {
    const s = Math.max(2, Math.round(config.params.short ?? 5))
    const l = Math.max(s + 1, Math.round(config.params.long ?? 20))
    const maS = calcSMA(closes, s)
    const maL = calcSMA(closes, l)
    for (let i = 1; i < n; i++) {
      if (maS[i - 1] != null && maL[i - 1] != null && maS[i] != null && maL[i] != null) {
        if (maS[i - 1]! <= maL[i - 1]! && maS[i]! > maL[i]!) buyFlags[i] = true
        if (maS[i - 1]! >= maL[i - 1]! && maS[i]! < maL[i]!) sellFlags[i] = true
      }
    }
  } else if (config.id === 'macd_cross') {
    const fast = Math.max(3, Math.round(config.params.fast ?? 12))
    const slow = Math.max(fast + 2, Math.round(config.params.slow ?? 26))
    const sig = Math.max(2, Math.round(config.params.signal ?? 9))
    const emaF = calcEMA(closes, fast)
    const emaS = calcEMA(closes, slow)
    const dif = emaF.map((v, i) => v - emaS[i])
    const dea = calcEMA(dif, sig)
    for (let i = slow; i < n; i++) {
      if (dif[i - 1] <= dea[i - 1] && dif[i] > dea[i]) buyFlags[i] = true
      if (dif[i - 1] >= dea[i - 1] && dif[i] < dea[i]) sellFlags[i] = true
    }
  } else if (config.id === 'nine_turn') {
    let up = 0
    let down = 0
    for (let i = 4; i < n; i++) {
      if (closes[i] > closes[i - 4]) {
        up++
        down = 0
        if (up === 9) {
          sellFlags[i] = true
          up = 0
        }
      } else if (closes[i] < closes[i - 4]) {
        down++
        up = 0
        if (down === 9) {
          buyFlags[i] = true
          down = 0
        }
      } else {
        up = 0
        down = 0
      }
    }
  } else if (config.id === 'rsi_reversion') {
    const period = Math.max(4, Math.round(config.params.period ?? 12))
    const os = config.params.oversold ?? 30
    const ob = config.params.overbought ?? 70
    const rsi = calcRSI(closes, period)
    for (let i = 1; i < n; i++) {
      if (rsi[i] != null && rsi[i - 1] != null) {
        if (rsi[i - 1]! >= os && rsi[i]! < os) buyFlags[i] = true
        if (rsi[i - 1]! <= ob && rsi[i]! > ob) sellFlags[i] = true
      }
    }
  } else if (config.id === 'boll_reversion') {
    const period = Math.max(10, Math.round(config.params.period ?? 20))
    const mult = config.params.mult ?? 2
    const mid = calcSMA(closes, period)
    for (let i = period; i < n; i++) {
      const m = mid[i]!
      let variance = 0
      for (let j = i - period + 1; j <= i; j++) {
        variance += (closes[j] - m) ** 2
      }
      const sd = Math.sqrt(variance / period)
      const upper = m + mult * sd
      const lower = m - mult * sd
      if (closes[i] <= lower) buyFlags[i] = true
      if (closes[i] >= upper) sellFlags[i] = true
    }
  }

  // 模拟单标的满仓进出
  const fee = Math.max(0, config.feeRate)
  let cash = 1.0
  let shares = 0
  let entryIdx = -1
  let entryPrice = 0

  const trades: BacktestTrade[] = []
  const signals: BacktestSignal[] = []
  const equityCurve: EquityPoint[] = []
  const firstClose = closes[0]
  const maxHold = config.id === 'nine_turn' ? Math.max(2, Math.round(config.params.maxHold ?? 12)) : Infinity

  let peakEquity = 1.0
  let maxDrawdown = 0

  for (let i = 0; i < n; i++) {
    const bar = bars[i]
    const holdingExpired = shares > 0 && entryIdx >= 0 && i - entryIdx >= maxHold

    if (shares === 0 && buyFlags[i]) {
      shares = (cash * (1 - fee)) / bar.close
      cash = 0
      entryIdx = i
      entryPrice = bar.close
      signals.push({ timestamp: bar.timestamp, side: 'BUY', price: bar.close })
    } else if (shares > 0 && (sellFlags[i] || holdingExpired)) {
      cash = shares * bar.close * (1 - fee)
      const retPct = ((bar.close * (1 - fee)) / (entryPrice * (1 + fee)) - 1) * 100
      trades.push({
        entryDate: bars[entryIdx].trade_date,
        entryPrice,
        entryTimestamp: bars[entryIdx].timestamp,
        exitDate: bar.trade_date,
        exitPrice: bar.close,
        exitTimestamp: bar.timestamp,
        returnPct: retPct,
        holdingBars: i - entryIdx,
      })
      signals.push({ timestamp: bar.timestamp, side: 'SELL', price: bar.close })
      shares = 0
      entryIdx = -1
    }

    const equity = shares > 0 ? shares * bar.close : cash
    if (equity > peakEquity) peakEquity = equity
    const dd = peakEquity > 0 ? ((peakEquity - equity) / peakEquity) * 100 : 0
    if (dd > maxDrawdown) maxDrawdown = dd

    equityCurve.push({
      date: bar.trade_date,
      strategy: Number(equity.toFixed(4)),
      benchmark: Number((bar.close / firstClose).toFixed(4)),
    })
  }

  // 若回测结束仍持有仓位，按最后一根收盘价记未平仓浮盈
  if (shares > 0 && entryIdx >= 0) {
    const last = bars[n - 1]
    const retPct = ((last.close * (1 - fee)) / (entryPrice * (1 + fee)) - 1) * 100
    trades.push({
      entryDate: bars[entryIdx].trade_date,
      entryPrice,
      entryTimestamp: bars[entryIdx].timestamp,
      exitDate: last.trade_date,
      exitPrice: last.close,
      exitTimestamp: last.timestamp,
      returnPct: retPct,
      holdingBars: n - 1 - entryIdx,
      isOpen: true,
    })
  }

  const finalEquity = equityCurve[equityCurve.length - 1]?.strategy ?? 1
  const finalBench = equityCurve[equityCurve.length - 1]?.benchmark ?? 1
  const totalReturn = (finalEquity - 1) * 100
  const benchmarkReturn = (finalBench - 1) * 100

  const wins = trades.filter((t) => t.returnPct > 0)
  const losses = trades.filter((t) => t.returnPct <= 0)
  const winRate = trades.length > 0 ? (wins.length / trades.length) * 100 : 0
  const grossWin = wins.reduce((s, t) => s + t.returnPct, 0)
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.returnPct, 0))
  const profitFactor = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 9.99 : 0
  const avgHoldingBars = trades.length > 0 ? trades.reduce((s, t) => s + t.holdingBars, 0) / trades.length : 0

  return {
    trades,
    signals,
    equityCurve,
    metrics: {
      totalReturn,
      benchmarkReturn,
      excessReturn: totalReturn - benchmarkReturn,
      winRate,
      maxDrawdown,
      profitFactor,
      tradeCount: trades.length,
      avgHoldingBars,
    },
  }
}

export function generateBacktestPythonCode(symbol: SymbolItem, config: StrategyConfig, rawKey: string): string {
  const key = rawKey.trim() || 'tsk_你的内部key'
  const api = symbol.market === 'crypto' ? 'crypto_kline' : symbol.market === 'cn' ? 'stk_factor_pro' : 'hkus_daily'
  const paramStr =
    symbol.market === 'crypto'
      ? `symbol='${symbol.ts_code}', freq='D', limit=240`
      : `ts_code='${symbol.ts_code}', start_date='20250601'`
  const closeCol = symbol.market === 'cn' ? 'close_qfq' : 'close'

  return `import requests
import pandas as pd

# 1. 从 Tushare 网关拉取 ${symbol.name} (${symbol.ts_code}) 历史行情
r = requests.post('${PUBLIC_GATEWAY_ORIGIN}', timeout=30, json={
    'api_name': '${api}',
    'token': '${key}',
    'params': {${paramStr.replace(/(\w+)=/g, "'$1': ")}},
})
res = r.json()
df = pd.DataFrame(res['data']['items'], columns=res['data']['fields'])
df = df.sort_values(df.columns[1]).reset_index(drop=True)
close = df['${closeCol}'].astype(float)

# 2. 策略信号: ${STRATEGIES.find((s) => s.id === config.id)?.name ?? config.id} (${JSON.stringify(config.params)})
${
  config.id === 'ma_cross'
    ? `ma_s = close.rolling(${config.params.short ?? 5}).mean()
ma_l = close.rolling(${config.params.long ?? 20}).mean()
pos = (ma_s > ma_l).astype(int).shift(1).fillna(0)`
    : config.id === 'macd_cross'
      ? `dif = close.ewm(span=${config.params.fast ?? 12}).mean() - close.ewm(span=${config.params.slow ?? 26}).mean()
dea = dif.ewm(span=${config.params.signal ?? 9}).mean()
pos = (dif > dea).astype(int).shift(1).fillna(0)`
      : `ma_mid = close.rolling(${config.params.period ?? 20}).mean()
pos = (close > ma_mid).astype(int).shift(1).fillna(0)`
}

# 3. 计算净值曲线（单边费率 ${(config.feeRate * 100).toFixed(2)}%）
ret = close.pct_change().fillna(0)
turnover = pos.diff().abs().fillna(0)
strat_ret = pos * ret - turnover * ${config.feeRate}
df['strategy_nav'] = (1 + strat_ret).cumprod()
df['benchmark_nav'] = (1 + ret).cumprod()
print(df[['strategy_nav', 'benchmark_nav']].tail())`
}
