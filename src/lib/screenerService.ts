import { useAppStore } from '../store/useAppStore'
import { fetchStockCatalog } from './dataService'
import { daysAgoYYYYMMDD } from './format'
import { PUBLIC_GATEWAY_ORIGIN, queryGateway } from './gateway'

export interface ScreenerRow {
  ts_code: string
  name: string
  industry: string
  trade_date: string
  close: number
  pct_chg: number
  turnover_rate: number
  volume_ratio: number
  pe_ttm: number | null
  pb: number | null
  dv_ttm: number | null
  total_mv: number // 亿元
  ma5: number | null
  ma10: number | null
  ma20: number | null
  ma60: number | null
  macd_dif: number | null
  macd_dea: number | null
  macd: number | null
  kdj_k: number | null
  kdj_d: number | null
  kdj_j: number | null
  rsi_6: number | null
  rsi_12: number | null
  boll_upper: number | null
  boll_mid: number | null
  boll_lower: number | null
  cci: number | null
  nine_turn?: '+9' | '-9' | ''
  // 派生形态标签
  signals: string[]
}

export interface ScreenerFilters {
  presetId: string
  excludeST: boolean
  industry: string
  signalTag: string // '' | '多头排列' | 'MACD多头' | '布林突破' | 'KDJ超卖' | 'RSI超卖' | '低9结构' | '高9结构'
  minPctChg?: number
  maxPctChg?: number
  minRsi6?: number
  maxRsi6?: number
  minKdjJ?: number
  maxKdjJ?: number
  minPe?: number
  maxPe?: number
  maxPb?: number
  minDv?: number
  minMv?: number // 亿元
  minVolumeRatio?: number
  minTurnover?: number
}

export interface ScreenerPreset {
  id: string
  name: string
  badge: string
  desc: string
  filters: Partial<ScreenerFilters>
}

export const DEFAULT_FILTERS: ScreenerFilters = {
  presetId: 'all',
  excludeST: true,
  industry: '',
  signalTag: '',
}

export const SCREENER_PRESETS: ScreenerPreset[] = [
  {
    id: 'all',
    name: '全市场总览',
    badge: '全部',
    desc: '浏览全市场最新交易日技术指标与估值快照',
    filters: { signalTag: '' },
  },
  {
    id: 'ma_bull',
    name: '均线多头排列',
    badge: '趋势',
    desc: '收盘价 > MA5 > MA10 > MA20 > MA60 且当日收红',
    filters: { signalTag: '多头排列', minPctChg: 0 },
  },
  {
    id: 'macd_bull',
    name: 'MACD 强势放量',
    badge: '动量',
    desc: 'MACD 零轴上方多头 + 量比 > 1.2 + 换手 > 1.5%',
    filters: { signalTag: 'MACD多头', minVolumeRatio: 1.2, minTurnover: 1.5 },
  },
  {
    id: 'oversold',
    name: 'RSI + KDJ 双超卖',
    badge: '抄底',
    desc: 'RSI(6) < 32 且 KDJ-J < 20，寻找短线超跌反弹机会',
    filters: { maxRsi6: 32, maxKdjJ: 20, minMv: 50 },
  },
  {
    id: 'boll_break',
    name: '布林上轨突破',
    badge: '起爆',
    desc: '收盘强势突破布林上轨，搭配量比 > 1.3 确认突破',
    filters: { signalTag: '布林突破', minVolumeRatio: 1.3 },
  },
  {
    id: 'high_div',
    name: '高股息低估蓝筹',
    badge: '红利',
    desc: 'PE(TTM) 0~22 · PB < 2.5 · 股息率 > 3% · 市值 > 100亿',
    filters: { minPe: 0.1, maxPe: 22, maxPb: 2.5, minDv: 3, minMv: 100 },
  },
  {
    id: 'nine_low',
    name: '神奇九转低9共振',
    badge: '特色',
    desc: '当日触发神奇九转底部 -9 结构，捕捉阶段拐点',
    filters: { signalTag: '低9结构' },
  },
]

function computeSignals(r: Omit<ScreenerRow, 'signals'>): string[] {
  const tags: string[] = []
  if (
    r.ma5 != null &&
    r.ma10 != null &&
    r.ma20 != null &&
    r.ma60 != null &&
    r.close > r.ma5 &&
    r.ma5 > r.ma10 &&
    r.ma10 > r.ma20 &&
    r.ma20 > r.ma60
  ) {
    tags.push('多头排列')
  }
  if (r.macd_dif != null && r.macd_dea != null && r.macd != null && r.macd_dif > r.macd_dea && r.macd > 0 && r.macd_dif > 0) {
    tags.push('MACD多头')
  }
  if (r.boll_upper != null && r.close >= r.boll_upper) {
    tags.push('布林突破')
  }
  if (r.rsi_6 != null && r.rsi_6 < 30) {
    tags.push('RSI超卖')
  }
  if (r.kdj_j != null && r.kdj_j < 15) {
    tags.push('KDJ超卖')
  }
  if (r.nine_turn === '-9') tags.push('低9结构')
  if (r.nine_turn === '+9') tags.push('高9结构')
  return tags
}

// 演示模式高质量 50 只代表样本池
function buildDemoScreenerPool(): { rows: ScreenerRow[]; tradeDate: string; isDemo: boolean } {
  const seeds: Array<[string, string, string, number, number]> = [
    ['600519.SH', '贵州茅台', '白酒', 1481.8, 18523],
    ['300750.SZ', '宁德时代', '电池', 252.4, 11120],
    ['002594.SZ', '比亚迪', '汽车整车', 301.5, 8760],
    ['688981.SH', '中芯国际', '半导体', 98.2, 7820],
    ['601318.SH', '中国平安', '保险', 54.8, 9980],
    ['600036.SH', '招商银行', '银行', 39.6, 9990],
    ['600900.SH', '长江电力', '电力', 29.4, 7190],
    ['601088.SH', '中国神华', '煤炭', 41.2, 8180],
    ['600938.SH', '中国海油', '石油石化', 28.6, 13600],
    ['000858.SZ', '五粮液', '白酒', 142.6, 5535],
    ['000333.SZ', '美的集团', '白色家电', 73.5, 5620],
    ['600276.SH', '恒瑞医药', '化学制药', 48.2, 3075],
    ['300059.SZ', '东方财富', '证券', 25.4, 4010],
    ['600030.SH', '中信证券', '证券', 29.8, 4415],
    ['002371.SZ', '北方华创', '半导体', 416.0, 2210],
    ['688041.SH', '海光信息', '半导体', 128.5, 2985],
    ['300308.SZ', '中际旭创', '通信设备', 152.3, 1705],
    ['002475.SZ', '立讯精密', '消费电子', 43.2, 3120],
    ['601899.SH', '紫金矿业', '工业金属', 17.4, 4625],
    ['601398.SH', '工商银行', '银行', 6.42, 22880],
    ['601288.SH', '农业银行', '银行', 5.18, 18120],
    ['600028.SH', '中国石化', '石油石化', 6.35, 7720],
    ['601857.SH', '中国石油', '石油石化', 8.46, 15480],
    ['600887.SH', '伊利股份', '乳品', 28.9, 1840],
    ['000651.SZ', '格力电器', '白色家电', 45.2, 2545],
    ['002415.SZ', '海康威视', '计算机设备', 31.8, 2935],
    ['688111.SH', '金山办公', '软件开发', 312.5, 1445],
    ['002230.SZ', '科大讯飞', '软件开发', 55.4, 1280],
    ['600584.SH', '长电科技', '半导体', 42.8, 765],
    ['002463.SZ', '沪电股份', '元件', 45.6, 872],
    ['600760.SH', '中航沈飞', '航空装备', 51.2, 1410],
    ['300124.SZ', '汇川技术', '自动化设备', 64.5, 1725],
    ['601012.SH', '隆基绿能', '光伏设备', 17.2, 1303],
    ['300274.SZ', '阳光电源', '光伏设备', 86.4, 1790],
    ['603259.SH', '药明康德', '医疗服务', 54.6, 1590],
    ['300760.SZ', '迈瑞医疗', '医疗器械', 268.5, 3255],
    ['000001.SZ', '平安银行', '银行', 11.52, 2235],
    ['600048.SH', '保利发展', '房地产开发', 9.85, 1178],
    ['601668.SH', '中国建筑', '基础建设', 5.92, 2465],
    ['600050.SH', '中国联通', '通信服务', 5.46, 1735],
    ['601728.SH', '中国电信', '通信服务', 6.82, 6240],
    ['600941.SH', '中国移动', '通信服务', 108.4, 23240],
    ['002027.SZ', '分众传媒', '广告营销', 7.12, 1028],
    ['601601.SH', '中国太保', '保险', 35.4, 3405],
    ['600690.SH', '海尔智家', '白色家电', 29.8, 2795],
    ['000568.SZ', '泸州老窖', '白酒', 136.4, 2005],
    ['002304.SZ', '洋河股份', '白酒', 84.2, 1268],
    ['603501.SH', '韦尔股份', '半导体', 108.6, 1320],
  ]

  const rows: ScreenerRow[] = seeds.map(([ts_code, name, industry, close, total_mv], idx) => {
    const mode = idx % 6
    const pct_chg =
      mode === 0
        ? Number((2.2 + (idx % 5) * 1.1).toFixed(2))
        : mode === 1
          ? Number((3.8 + (idx % 4) * 1.4).toFixed(2))
          : mode === 2
            ? Number((-3.6 + (idx % 3) * 0.7).toFixed(2))
            : mode === 3
              ? Number((5.2 + (idx % 3) * 1.2).toFixed(2))
              : mode === 4
                ? Number((0.4 + (idx % 4) * 0.3).toFixed(2))
                : Number((-2.8 - (idx % 3) * 0.8).toFixed(2))

    const ma5 = mode === 0 || mode === 1 || mode === 3 ? close * 0.985 : close * 1.02
    const ma10 = mode === 0 || mode === 1 || mode === 3 ? close * 0.965 : close * 1.04
    const ma20 = mode === 0 || mode === 1 || mode === 3 ? close * 0.94 : close * 1.06
    const ma60 = mode === 0 || mode === 1 || mode === 3 ? close * 0.9 : close * 1.08

    const macd_dif = mode === 0 || mode === 1 || mode === 3 ? 1.45 + (idx % 4) * 0.3 : -0.85
    const macd_dea = mode === 0 || mode === 1 || mode === 3 ? 0.95 + (idx % 4) * 0.2 : -0.4
    const macd = Number(((macd_dif - macd_dea) * 2).toFixed(3))

    const rsi_6 = mode === 2 || mode === 5 ? 18 + (idx % 12) : mode === 3 ? 74 + (idx % 10) : 52 + (idx % 18)
    const kdj_j = mode === 2 || mode === 5 ? 4 + (idx % 14) : mode === 3 ? 88 + (idx % 12) : 55 + (idx % 25)
    const boll_mid = ma20
    const boll_upper = mode === 3 ? close * 0.992 : close * 1.06
    const boll_lower = close * 0.91

    const isHighDiv = mode === 4 || ['银行', '煤炭', '石油石化', '电力', '白色家电', '通信服务'].includes(industry)
    const pe_ttm = isHighDiv ? Number((6.2 + (idx % 9) * 1.3).toFixed(1)) : Number((18.5 + (idx % 11) * 3.8).toFixed(1))
    const pb = isHighDiv ? Number((0.68 + (idx % 8) * 0.18).toFixed(2)) : Number((2.4 + (idx % 7) * 0.85).toFixed(2))
    const dv_ttm = isHighDiv ? Number((3.6 + (idx % 6) * 0.55).toFixed(2)) : Number((0.8 + (idx % 5) * 0.45).toFixed(2))

    const base: Omit<ScreenerRow, 'signals'> = {
      ts_code,
      name,
      industry,
      trade_date: '20261204',
      close,
      pct_chg,
      turnover_rate: Number((0.6 + (idx % 7) * 0.85).toFixed(2)),
      volume_ratio: Number((mode === 1 || mode === 3 ? 1.55 + (idx % 5) * 0.35 : 0.78 + (idx % 4) * 0.2).toFixed(2)),
      pe_ttm,
      pb,
      dv_ttm,
      total_mv,
      ma5,
      ma10,
      ma20,
      ma60,
      macd_dif,
      macd_dea,
      macd,
      kdj_k: Number(Math.max(10, Math.min(90, kdj_j * 0.8 + 10)).toFixed(1)),
      kdj_d: Number(Math.max(12, Math.min(88, kdj_j * 0.75 + 12)).toFixed(1)),
      kdj_j: Number(kdj_j.toFixed(1)),
      rsi_6: Number(rsi_6.toFixed(1)),
      rsi_12: Number((rsi_6 * 0.88 + 6).toFixed(1)),
      boll_upper,
      boll_mid,
      boll_lower,
      cci: mode === 3 ? 135 : mode === 2 ? -125 : 42,
      nine_turn: mode === 5 ? '-9' : idx % 13 === 0 ? '+9' : '',
    }
    return { ...base, signals: computeSignals(base) }
  })

  return { rows, tradeDate: '20261204', isDemo: true }
}

const optNum = (v: unknown): number | null => {
  if (v == null || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

// 实盘：1 次 stk_factor_pro 全市场拉取（自动探测最近有数据的交易日）+ 本地 stock_basic 名称/行业映射
export async function fetchMarketScreenerSnapshot(): Promise<{
  rows: ScreenerRow[]
  tradeDate: string
  isDemo: boolean
}> {
  const { demoMode, keyInfo } = useAppStore.getState()
  if (demoMode) return buildDemoScreenerPool()
  if (!keyInfo?.ok || !keyInfo.scopes.includes('cn')) {
    return { rows: [], tradeDate: '', isDemo: false }
  }

  const fields = [
    'ts_code',
    'trade_date',
    'close_qfq',
    'close',
    'pct_chg',
    'turnover_rate',
    'volume_ratio',
    'pe_ttm',
    'pb',
    'dv_ttm',
    'total_mv',
    'ma_qfq_5',
    'ma_qfq_10',
    'ma_qfq_20',
    'ma_qfq_60',
    'macd_dif_qfq',
    'macd_dea_qfq',
    'macd_qfq',
    'kdj_k_qfq',
    'kdj_d_qfq',
    'kdj_qfq',
    'rsi_qfq_6',
    'rsi_qfq_12',
    'boll_upper_qfq',
    'boll_mid_qfq',
    'boll_lower_qfq',
    'cci_qfq',
  ].join(',')

  // 先查最近 10 天交易日历（只找已开市日期），最多尝试最近 3 个交易日找到 stk_factor_pro 最新已落盘快照
  let candidateDates: string[] = []
  try {
    const calRows = await queryGateway<Record<string, unknown>>('trade_cal', {
      exchange: 'SSE',
      start_date: daysAgoYYYYMMDD(12),
      end_date: daysAgoYYYYMMDD(0),
      is_open: '1',
    })
    candidateDates = calRows
      .map((r) => String(r.cal_date || ''))
      .filter((d) => /^\d{8}$/.test(d))
      .sort((a, b) => b.localeCompare(a))
      .slice(0, 4)
  } catch {
    candidateDates = [daysAgoYYYYMMDD(0), daysAgoYYYYMMDD(1), daysAgoYYYYMMDD(2), daysAgoYYYYMMDD(3)]
  }

  let rawRows: Record<string, unknown>[] = []
  let resolvedDate = ''
  for (const d of candidateDates) {
    const res = await queryGateway<Record<string, unknown>>('stk_factor_pro', { trade_date: d }, fields)
    if (res.length > 100) {
      rawRows = res
      resolvedDate = d
      break
    }
  }

  if (rawRows.length === 0) {
    return { rows: [], tradeDate: '', isDemo: false }
  }

  // 并行加载已缓存的股票名称/行业 + 可选当日神奇九转信号
  const [catalog, nineTurnMap] = await Promise.all([
    fetchStockCatalog().catch(() => []),
    (async () => {
      const m = new Map<string, '+9' | '-9'>()
      try {
        const dt = `${resolvedDate.slice(0, 4)}-${resolvedDate.slice(4, 6)}-${resolvedDate.slice(6, 8)} 00:00:00`
        const ntRows = await queryGateway<Record<string, unknown>>(
          'stk_nineturn',
          { trade_date: dt, freq: 'daily' },
          'ts_code,nine_up_turn,nine_down_turn',
        )
        for (const r of ntRows) {
          const code = String(r.ts_code || '')
          if (String(r.nine_up_turn || '').includes('9')) m.set(code, '+9')
          else if (String(r.nine_down_turn || '').includes('9')) m.set(code, '-9')
        }
      } catch {
        // 神奇九转接口未更新时不阻断主流程
      }
      return m
    })(),
  ])

  const metaMap = new Map(catalog.map((s) => [s.ts_code, s]))

  const rows: ScreenerRow[] = rawRows
    .map((r) => {
      const code = String(r.ts_code || '')
      const meta = metaMap.get(code)
      const close = optNum(r.close_qfq) ?? optNum(r.close) ?? 0
      const base: Omit<ScreenerRow, 'signals'> = {
        ts_code: code,
        name: meta?.name || code,
        industry: meta?.industry || '其他',
        trade_date: resolvedDate,
        close,
        pct_chg: optNum(r.pct_chg) ?? 0,
        turnover_rate: optNum(r.turnover_rate) ?? 0,
        volume_ratio: optNum(r.volume_ratio) ?? 0,
        pe_ttm: optNum(r.pe_ttm),
        pb: optNum(r.pb),
        dv_ttm: optNum(r.dv_ttm),
        total_mv: Number(((optNum(r.total_mv) ?? 0) / 1e4).toFixed(1)),
        ma5: optNum(r.ma_qfq_5),
        ma10: optNum(r.ma_qfq_10),
        ma20: optNum(r.ma_qfq_20),
        ma60: optNum(r.ma_qfq_60),
        macd_dif: optNum(r.macd_dif_qfq),
        macd_dea: optNum(r.macd_dea_qfq),
        macd: optNum(r.macd_qfq),
        kdj_k: optNum(r.kdj_k_qfq),
        kdj_d: optNum(r.kdj_d_qfq),
        kdj_j: optNum(r.kdj_qfq),
        rsi_6: optNum(r.rsi_qfq_6),
        rsi_12: optNum(r.rsi_qfq_12),
        boll_upper: optNum(r.boll_upper_qfq),
        boll_mid: optNum(r.boll_mid_qfq),
        boll_lower: optNum(r.boll_lower_qfq),
        cci: optNum(r.cci_qfq),
        nine_turn: nineTurnMap.get(code) ?? '',
      }
      return { ...base, signals: computeSignals(base) }
    })
    .filter((r) => r.close > 0)

  return { rows, tradeDate: resolvedDate, isDemo: false }
}

export function applyScreenerFilters(rows: ScreenerRow[], f: ScreenerFilters): ScreenerRow[] {
  return rows.filter((r) => {
    if (f.excludeST && (r.name.includes('ST') || r.name.includes('退'))) return false
    if (f.industry && r.industry !== f.industry) return false
    if (f.signalTag && !r.signals.includes(f.signalTag)) return false
    if (f.minPctChg != null && r.pct_chg < f.minPctChg) return false
    if (f.maxPctChg != null && r.pct_chg > f.maxPctChg) return false
    if (f.minRsi6 != null && (r.rsi_6 == null || r.rsi_6 < f.minRsi6)) return false
    if (f.maxRsi6 != null && (r.rsi_6 == null || r.rsi_6 > f.maxRsi6)) return false
    if (f.minKdjJ != null && (r.kdj_j == null || r.kdj_j < f.minKdjJ)) return false
    if (f.maxKdjJ != null && (r.kdj_j == null || r.kdj_j > f.maxKdjJ)) return false
    if (f.minPe != null && (r.pe_ttm == null || r.pe_ttm < f.minPe)) return false
    if (f.maxPe != null && (r.pe_ttm == null || r.pe_ttm > f.maxPe)) return false
    if (f.maxPb != null && (r.pb == null || r.pb > f.maxPb)) return false
    if (f.minDv != null && (r.dv_ttm == null || r.dv_ttm < f.minDv)) return false
    if (f.minMv != null && r.total_mv < f.minMv) return false
    if (f.minVolumeRatio != null && r.volume_ratio < f.minVolumeRatio) return false
    if (f.minTurnover != null && r.turnover_rate < f.minTurnover) return false
    return true
  })
}

export function exportScreenerCsv(rows: ScreenerRow[], tradeDate: string) {
  const headers = ['代码', '名称', '行业', '收盘价', '涨跌幅%', '换手率%', '量比', 'PE(TTM)', 'PB', '股息率%', '总市值(亿)', 'RSI6', 'KDJ_J', 'MACD', '触发形态']
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      [
        r.ts_code,
        r.name,
        r.industry,
        r.close.toFixed(2),
        r.pct_chg.toFixed(2),
        r.turnover_rate.toFixed(2),
        r.volume_ratio.toFixed(2),
        r.pe_ttm?.toFixed(1) ?? '',
        r.pb?.toFixed(2) ?? '',
        r.dv_ttm?.toFixed(2) ?? '',
        r.total_mv.toFixed(1),
        r.rsi_6?.toFixed(1) ?? '',
        r.kdj_j?.toFixed(1) ?? '',
        r.macd?.toFixed(3) ?? '',
        r.signals.join('/'),
      ]
        .map(esc)
        .join(','),
    ),
  ]
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `tushare_screener_${tradeDate || 'latest'}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export function generateScreenerPythonCode(f: ScreenerFilters, tradeDate: string, rawKey: string): string {
  const key = rawKey.trim() || 'tsk_你的内部key'
  const conds: string[] = []
  if (f.signalTag === '多头排列') {
    conds.push("(df['close_qfq'] > df['ma_qfq_5']) & (df['ma_qfq_5'] > df['ma_qfq_10']) & (df['ma_qfq_10'] > df['ma_qfq_20']) & (df['ma_qfq_20'] > df['ma_qfq_60'])")
  }
  if (f.signalTag === 'MACD多头') {
    conds.push("(df['macd_dif_qfq'] > df['macd_dea_qfq']) & (df['macd_qfq'] > 0) & (df['macd_dif_qfq'] > 0)")
  }
  if (f.signalTag === '布林突破') {
    conds.push("(df['close_qfq'] >= df['boll_upper_qfq'])")
  }
  if (f.minPctChg != null) conds.push(`(df['pct_chg'] >= ${f.minPctChg})`)
  if (f.maxRsi6 != null) conds.push(`(df['rsi_qfq_6'] <= ${f.maxRsi6})`)
  if (f.maxKdjJ != null) conds.push(`(df['kdj_qfq'] <= ${f.maxKdjJ})`)
  if (f.minPe != null) conds.push(`(df['pe_ttm'] >= ${f.minPe})`)
  if (f.maxPe != null) conds.push(`(df['pe_ttm'] <= ${f.maxPe})`)
  if (f.maxPb != null) conds.push(`(df['pb'] <= ${f.maxPb})`)
  if (f.minDv != null) conds.push(`(df['dv_ttm'] >= ${f.minDv})`)
  if (f.minMv != null) conds.push(`(df['total_mv'] >= ${f.minMv * 10000})`)
  if (f.minVolumeRatio != null) conds.push(`(df['volume_ratio'] >= ${f.minVolumeRatio})`)
  if (f.minTurnover != null) conds.push(`(df['turnover_rate'] >= ${f.minTurnover})`)

  const filterExpr = conds.length > 0 ? conds.join(' & \\\n    ') : 'df["close_qfq"] > 0'

  return `import tushare as ts

pro = ts.pro_api('${key}')
pro._DataApi__http_url = '${PUBLIC_GATEWAY_ORIGIN}'

# 一次性拉取全市场当日 261 项专业技术面因子与估值
df = pro.stk_factor_pro(trade_date='${tradeDate || '20261204'}')

# 按当前界面条件筛选
mask = (
    ${filterExpr}
)
result = df[mask].sort_values('pct_chg', ascending=False)
print(f'命中 {len(result)} 只标的:')
print(result[['ts_code', 'close_qfq', 'pct_chg', 'pe_ttm', 'pb', 'dv_ttm', 'rsi_qfq_6', 'kdj_qfq']].head(20))`
}
