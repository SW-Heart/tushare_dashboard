export type ScopeKey = 'cn' | 'cnrt' | 'hkus' | 'info' | 'em' | 'ai'

export const SCOPE_META: Record<ScopeKey, { name: string; short: string; color: string; desc: string }> = {
  cn: { name: 'A股数据', short: 'A股', color: '#3b82f6', desc: 'Tushare Pro 日线、技术因子、筹码、资金流与财报' },
  cnrt: { name: 'A股实时行情', short: '实时', color: '#10b981', desc: '全市场快照、五档盘口、分钟线、实时板块与资金流' },
  hkus: { name: '港美股/加密', short: '港美股', color: '#8b5cf6', desc: '港美股复权行情、估值、期权链与加密货币' },
  info: { name: '资讯公告', short: '资讯', color: '#f59e0b', desc: '7×24 快讯、上市公司公告与券商研报' },
  em: { name: '东财数据', short: '东财', color: '#ec4899', desc: '涨停股池、龙虎榜席位、人气榜与核心题材' },
  ai: { name: 'AI 投研', short: 'AI', color: '#06b6d4', desc: '投研助手与大模型 API（OpenAI 兼容）' },
}

export interface KeyInfo {
  ok: boolean
  msg?: string
  expires_at?: number | null
  scopes: ScopeKey[]
}

export type MarketType = 'cn' | 'etf' | 'index' | 'hk' | 'us' | 'crypto'

export interface SymbolItem {
  ts_code: string
  name: string
  market: MarketType
  industry?: string
  cnspell?: string
}

export interface FactorBar {
  trade_date: string // YYYYMMDD or YYYY-MM-DD HH:mm:ss
  timestamp: number
  open: number
  high: number
  low: number
  close: number
  volume: number
  turnover?: number
  pct_chg?: number
  turnover_rate?: number
  // 服务端 stk_factor_pro 原始因子（可选）
  ma5?: number
  ma10?: number
  ma20?: number
  ma60?: number
  boll_upper?: number
  boll_mid?: number
  boll_lower?: number
  macd_dif?: number
  macd_dea?: number
  macd?: number
  kdj_k?: number
  kdj_d?: number
  kdj_j?: number
  rsi_6?: number
  rsi_12?: number
  rsi_24?: number
  cci?: number
  wr?: number
  // 神奇九转
  up_count?: number
  down_count?: number
  nine_up_turn?: string
  nine_down_turn?: string
}

export interface SnapshotQuote {
  ts_code: string
  name: string
  price: number
  pre_close: number
  open: number
  high: number
  low: number
  change: number
  pct_chg: number
  vol: number
  amount: number
  turnover_rate?: number
  volume_ratio?: number
  pe_ttm?: number
  pb?: number
  total_mv?: number // 亿元
  circ_mv?: number // 亿元
  trade_time?: string
  isRealtime?: boolean
  // 五档盘口（可选）
  bids?: Array<{ price: number; vol: number }>
  asks?: Array<{ price: number; vol: number }>
}

export interface ChipPerf {
  trade_date: string
  his_low: number
  his_high: number
  cost_5pct: number
  cost_15pct: number
  cost_50pct: number
  cost_85pct: number
  cost_95pct: number
  weight_avg: number
  winner_rate: number
}

export interface ChipPoint {
  trade_date: string
  price: number
  percent: number
}

export interface MoneyFlowItem {
  trade_date: string
  net_mf_amount: number // 万元
  buy_elg_amount: number
  sell_elg_amount: number
  buy_lg_amount: number
  sell_lg_amount: number
  buy_md_amount: number
  sell_md_amount: number
  buy_sm_amount: number
  sell_sm_amount: number
}

export interface SectorItem {
  sector_code: string
  name: string
  sector_type: string
  stock_count: number
  pct_chg: number
  amount: number
  lead_stock: string
  lead_ts_code: string
  lead_pct_chg: number
}

export interface RealtimeMoneyFlowRank {
  ts_code: string
  name: string
  price: number
  pct_chg: number
  amount: number
  main_net_inflow: number
  main_net_pct: number
}

export interface LimitPoolItem {
  trade_date: string
  pool: string
  ts_code: string
  name: string
  price: number
  pct_chg: number
  amount: number
  float_mv: number
  turnover_rate: number
  industry: string
  first_time: string
  last_time: string
  seal_amount: number
  open_times: number
  limit_times: number
  limit_stat: string
}

export interface TopListItem {
  trade_date: string
  ts_code: string
  name: string
  close: number
  pct_chg: number
  turnover_rate: number
  lhb_buy: number
  lhb_sell: number
  lhb_net: number
  lhb_amount: number
  reason: string
}

export interface FlashNewsItem {
  datetime: string
  title: string
  content: string
  tags: string
  src: string
}

export interface AnnouncementItem {
  ann_date: string
  ts_code: string
  name: string
  title: string
  url: string
}

export interface ResearchReportItem {
  publish_date: string
  title: string
  org: string
  rating: string
  eps_fy1?: number
  pe_fy1?: number
  url?: string
  pdf_url?: string
}

export interface CoreThemeItem {
  category: string
  keyword: string
  content: string
  is_key?: number
}

export interface CryptoFundingRateItem {
  symbol: string
  funding_time: string
  funding_rate: number
  next_funding_time?: string
}

export interface CryptoTickerRow {
  symbol: string
  price: number
  open_24h: number
  high_24h: number
  low_24h: number
  pct_chg: number
  vol_24h: number
  amount_24h: number
  bid: number
  ask: number
  trade_time: string
}

export interface HkusCompanyInfo {
  ts_code: string
  name: string
  long_name: string
  exchange: string
  currency: string
  sector: string
  industry: string
  country: string
  website: string
  employees?: number
  business_summary: string
}

export interface HkusIndicatorInfo {
  ts_code: string
  market_cap?: number
  pe_ttm?: number
  pe_fwd?: number
  pb?: number
  ps_ttm?: number
  roe?: number
  gross_margin?: number
  profit_margin?: number
  revenue_growth?: number
  earnings_growth?: number
  dividend_yield?: number
  target_low?: number
  target_mean?: number
  target_high?: number
  recommend?: string
  analyst_count?: number
  next_earnings_date?: string
}

export interface HkusRatingInfo {
  period: string
  strong_buy: number
  buy: number
  hold: number
  sell: number
  strong_sell: number
}

export interface SecFilingItem {
  form: string
  filing_date: string
  report_date?: string
  description: string
  url: string
}

export interface ApiSnippet {
  title: string
  apiName: string
  scope: ScopeKey
  params: Record<string, string | number>
  fields?: string
  description?: string
}
