import type {
  AnnouncementItem,
  ChipPerf,
  ChipPoint,
  CoreThemeItem,
  FactorBar,
  FlashNewsItem,
  LimitPoolItem,
  MoneyFlowItem,
  RealtimeMoneyFlowRank,
  ResearchReportItem,
  SectorItem,
  SnapshotQuote,
  SymbolItem,
  TopListItem,
} from '../types/finance'
import { formatDateYYYYMMDD } from './format'

function seededRandom(seedStr: string) {
  let h = 2166136261 >>> 0
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return () => {
    h += 0x6d2b79f5
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const BASE_PRICES: Record<string, number> = {
  '600519.SH': 1528.0,
  '300750.SZ': 246.5,
  '002594.SZ': 298.8,
  '688981.SH': 96.4,
  '000001.SZ': 11.48,
  '601318.SH': 52.6,
  '00700.HK': 418.2,
  NVDA: 138.6,
  AAPL: 229.4,
  'BTC-USDT': 94280.0,
}

export function generateDemoBars(symbol: SymbolItem, count = 180, freq: 'D' | 'W' | 'M' | '15m' | '60m' = 'D'): FactorBar[] {
  const rand = seededRandom(`${symbol.ts_code}_${freq}_2026`)
  const targetClose = BASE_PRICES[symbol.ts_code] ?? (15 + rand() * 85)
  const bars: FactorBar[] = []

  // 先生成随机游走序列，最后整体缩放到合理的价格区间
  const rawCloses: number[] = [100]
  let trend = 0
  for (let i = 1; i < count; i++) {
    if (i % 18 === 0) trend = (rand() - 0.47) * 0.008
    const shock = (rand() - 0.495) * (symbol.market === 'crypto' ? 0.048 : 0.032)
    rawCloses.push(Math.max(10, rawCloses[i - 1] * (1 + trend + shock)))
  }
  const scale = targetClose / rawCloses[rawCloses.length - 1]

  const now = new Date()
  const dates: Date[] = []
  const cursor = new Date(now)
  while (dates.length < count) {
    if (freq === 'D') {
      const dow = cursor.getDay()
      if (symbol.market === 'crypto' || (dow !== 0 && dow !== 6)) {
        dates.unshift(new Date(cursor))
      }
      cursor.setDate(cursor.getDate() - 1)
    } else if (freq === 'W') {
      dates.unshift(new Date(cursor))
      cursor.setDate(cursor.getDate() - 7)
    } else if (freq === 'M') {
      dates.unshift(new Date(cursor))
      cursor.setMonth(cursor.getMonth() - 1)
    } else {
      const stepMin = freq === '15m' ? 15 : 60
      dates.unshift(new Date(cursor))
      cursor.setMinutes(cursor.getMinutes() - stepMin)
    }
  }

  let upStreak = 0
  let downStreak = 0

  for (let i = 0; i < count; i++) {
    const close = Number((rawCloses[i] * scale).toFixed(symbol.market === 'crypto' ? 1 : 2))
    const prevClose = i > 0 ? bars[i - 1].close : Number((close * (1 - (rand() - 0.5) * 0.015)).toFixed(2))
    const open = Number((prevClose * (1 + (rand() - 0.5) * 0.014)).toFixed(2))
    const bodyMax = Math.max(open, close)
    const bodyMin = Math.min(open, close)
    const high = Number((bodyMax * (1 + rand() * 0.018)).toFixed(2))
    const low = Number((bodyMin * (1 - rand() * 0.018)).toFixed(2))
    const pct_chg = prevClose > 0 ? Number((((close - prevClose) / prevClose) * 100).toFixed(2)) : 0
    const volBase = symbol.market === 'crypto' ? 18000 : 85000
    const volume = Math.round(volBase * (0.45 + rand() * 1.45) * (1 + Math.abs(pct_chg) * 0.25))
    const turnover = Math.round(volume * close * (symbol.market === 'cn' ? 100 : 1))
    const d = dates[i]

    // 神奇九转逻辑：连续收盘高于/低于前第4根K线收盘
    let nine_up_turn = ''
    let nine_down_turn = ''
    if (i >= 4) {
      if (close > bars[i - 4].close) {
        upStreak++
        downStreak = 0
        if (upStreak === 9) {
          nine_up_turn = '+9'
          upStreak = 0
        }
      } else if (close < bars[i - 4].close) {
        downStreak++
        upStreak = 0
        if (downStreak === 9) {
          nine_down_turn = '-9'
          downStreak = 0
        }
      } else {
        upStreak = 0
        downStreak = 0
      }
    }

    const trade_date =
      freq === '15m' || freq === '60m'
        ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:00`
        : formatDateYYYYMMDD(d)

    bars.push({
      trade_date,
      timestamp: d.getTime(),
      open,
      high,
      low,
      close,
      volume,
      turnover,
      pct_chg,
      turnover_rate: Number((0.4 + rand() * 3.8).toFixed(2)),
      up_count: upStreak,
      down_count: downStreak,
      nine_up_turn,
      nine_down_turn,
    })
  }
  return bars
}

export function generateDemoSnapshot(symbol: SymbolItem, bars: FactorBar[]): SnapshotQuote {
  const last = bars[bars.length - 1]
  const prev = bars[bars.length - 2] ?? last
  const rand = seededRandom(`${symbol.ts_code}_snap`)
  const change = Number((last.close - prev.close).toFixed(2))
  const pct_chg = prev.close ? Number(((change / prev.close) * 100).toFixed(2)) : 0
  const tick = last.close > 500 ? 0.5 : last.close > 50 ? 0.05 : 0.01

  const bids = Array.from({ length: 5 }, (_, i) => ({
    price: Number((last.close - tick * (i + 1)).toFixed(2)),
    vol: Math.round(120 + rand() * 2400),
  }))
  const asks = Array.from({ length: 5 }, (_, i) => ({
    price: Number((last.close + tick * (i + 1)).toFixed(2)),
    vol: Math.round(120 + rand() * 2400),
  }))

  return {
    ts_code: symbol.ts_code,
    name: symbol.name,
    price: last.close,
    pre_close: prev.close,
    open: last.open,
    high: last.high,
    low: last.low,
    change,
    pct_chg,
    vol: last.volume,
    amount: last.turnover ?? last.volume * last.close * 100,
    turnover_rate: last.turnover_rate ?? 1.65,
    volume_ratio: Number((0.75 + rand() * 1.4).toFixed(2)),
    pe_ttm: Number((12 + rand() * 38).toFixed(2)),
    pb: Number((1.2 + rand() * 6.5).toFixed(2)),
    total_mv: Number((450 + rand() * 14500).toFixed(1)),
    circ_mv: Number((380 + rand() * 12500).toFixed(1)),
    trade_time: '演示实时快照',
    isRealtime: true,
    bids,
    asks,
  }
}

export function generateDemoChips(symbol: SymbolItem, bars: FactorBar[]): { perf: ChipPerf; chips: ChipPoint[] } {
  const recent = bars.slice(-90)
  const last = recent[recent.length - 1]
  const minP = Math.min(...recent.map((b) => b.low)) * 0.96
  const maxP = Math.max(...recent.map((b) => b.high)) * 1.04
  const bins = 48
  const step = (maxP - minP) / bins
  const rand = seededRandom(`${symbol.ts_code}_chips`)

  // 生成双峰筹码结构
  const peak1 = minP + (maxP - minP) * (0.36 + rand() * 0.14)
  const peak2 = minP + (maxP - minP) * (0.64 + rand() * 0.16)
  const sigma1 = (maxP - minP) * 0.09
  const sigma2 = (maxP - minP) * 0.12

  const raw: Array<{ price: number; w: number }> = []
  let total = 0
  for (let i = 0; i < bins; i++) {
    const price = Number((minP + step * (i + 0.5)).toFixed(2))
    const g1 = Math.exp(-0.5 * Math.pow((price - peak1) / sigma1, 2))
    const g2 = 0.72 * Math.exp(-0.5 * Math.pow((price - peak2) / sigma2, 2))
    const w = (g1 + g2) * (0.85 + rand() * 0.3)
    raw.push({ price, w })
    total += w
  }

  let cum = 0
  let winner = 0
  let weightAvg = 0
  let cost5 = minP
  let cost15 = minP
  let cost50 = last.close
  let cost85 = maxP
  let cost95 = maxP

  const chips: ChipPoint[] = raw.map((item) => {
    const pct = Number(((item.w / total) * 100).toFixed(2))
    cum += pct
    weightAvg += item.price * (item.w / total)
    if (item.price <= last.close) winner += pct
    if (cum >= 5 && cost5 === minP) cost5 = item.price
    if (cum >= 15 && cost15 === minP) cost15 = item.price
    if (cum >= 50 && cost50 === last.close) cost50 = item.price
    if (cum >= 85 && cost85 === maxP) cost85 = item.price
    if (cum >= 95 && cost95 === maxP) cost95 = item.price
    return { trade_date: last.trade_date, price: item.price, percent: pct }
  })

  return {
    perf: {
      trade_date: last.trade_date,
      his_low: Number(minP.toFixed(2)),
      his_high: Number(maxP.toFixed(2)),
      cost_5pct: cost5,
      cost_15pct: cost15,
      cost_50pct: cost50,
      cost_85pct: cost85,
      cost_95pct: cost95,
      weight_avg: Number(weightAvg.toFixed(2)),
      winner_rate: Number(Math.min(99.5, Math.max(0.5, winner)).toFixed(1)),
    },
    chips,
  }
}

export function generateDemoMoneyFlow(symbol: SymbolItem, bars: FactorBar[]): MoneyFlowItem[] {
  const rand = seededRandom(`${symbol.ts_code}_mf`)
  return bars.slice(-30).map((b) => {
    const dir = (b.pct_chg ?? 0) >= 0 ? 1 : -1
    const base = 3000 + rand() * 28000
    const elgNet = dir * base * (0.4 + rand() * 0.7)
    const lgNet = dir * base * (0.15 + rand() * 0.4) * (rand() > 0.25 ? 1 : -0.6)
    const mdNet = -dir * base * (0.1 + rand() * 0.3)
    const smNet = -(elgNet + lgNet + mdNet) * (0.65 + rand() * 0.3)
    const buyElg = Math.abs(elgNet) + 4000 + rand() * 8000
    const sellElg = buyElg - elgNet
    const buyLg = Math.abs(lgNet) + 5000 + rand() * 9000
    const sellLg = buyLg - lgNet
    const buyMd = Math.abs(mdNet) + 6000 + rand() * 8000
    const sellMd = buyMd - mdNet
    const buySm = Math.abs(smNet) + 5000 + rand() * 7000
    const sellSm = buySm - smNet
    return {
      trade_date: b.trade_date,
      net_mf_amount: Number((elgNet + lgNet).toFixed(1)),
      buy_elg_amount: Number(buyElg.toFixed(1)),
      sell_elg_amount: Number(sellElg.toFixed(1)),
      buy_lg_amount: Number(buyLg.toFixed(1)),
      sell_lg_amount: Number(sellLg.toFixed(1)),
      buy_md_amount: Number(buyMd.toFixed(1)),
      sell_md_amount: Number(sellMd.toFixed(1)),
      buy_sm_amount: Number(buySm.toFixed(1)),
      sell_sm_amount: Number(sellSm.toFixed(1)),
    }
  })
}

export function generateDemoCoreThemes(symbol: SymbolItem): CoreThemeItem[] {
  return [
    { category: '行业龙头', keyword: symbol.industry || '核心资产', content: `${symbol.name}处于行业第一梯队，具备稳定的现金流与品牌护城河，机构持仓集中度较高。`, is_key: 1 },
    { category: '资金关注', keyword: '沪深300 / 陆股通', content: '长期作为北向资金与核心宽基 ETF 的重要权重标的，成交流动性充沛。', is_key: 1 },
    { category: '业绩催化', keyword: '估值修复与分红提升', content: '持续推进回购与高比例现金分红，自由现金流收益率具备吸引力。', is_key: 0 },
  ]
}

export function generateDemoAnnouncements(symbol: SymbolItem): AnnouncementItem[] {
  const today = formatDateYYYYMMDD(new Date())
  return [
    { ann_date: today, ts_code: symbol.ts_code, name: symbol.name, title: `${symbol.name}：关于推进股份回购进展情况的公告`, url: '#' },
    { ann_date: today, ts_code: symbol.ts_code, name: symbol.name, title: `${symbol.name}：2026年第三季度主要经营数据与财务摘要`, url: '#' },
    { ann_date: today, ts_code: symbol.ts_code, name: symbol.name, title: `${symbol.name}：关于召开年度业绩说明会及投资者调研纪要`, url: '#' },
  ]
}

export function generateDemoReports(symbol: SymbolItem): ResearchReportItem[] {
  const today = formatDateYYYYMMDD(new Date())
  return [
    { publish_date: today, title: `${symbol.name}深度跟踪：盈利韧性凸显，估值处于历史低分位`, org: '中信证券', rating: '买入', eps_fy1: 68.5, pe_fy1: 21.8 },
    { publish_date: today, title: `Q3 业绩符合预期，高分红筑牢长期安全边际`, org: '华泰证券', rating: '增持', eps_fy1: 66.2, pe_fy1: 22.5 },
    { publish_date: today, title: `行业格局持续出清，龙头份额稳步扩张`, org: '国泰君安', rating: '买入', eps_fy1: 69.1, pe_fy1: 21.4 },
  ]
}

export const DEMO_SECTORS: SectorItem[] = [
  { sector_code: 'new_bdt', name: '半导体', sector_type: 'industry', stock_count: 158, pct_chg: 4.18, amount: 892e8, lead_stock: '中芯国际', lead_ts_code: '688981.SH', lead_pct_chg: 9.85 },
  { sector_code: 'new_dc', name: '电池与新能源', sector_type: 'industry', stock_count: 112, pct_chg: 2.86, amount: 745e8, lead_stock: '宁德时代', lead_ts_code: '300750.SZ', lead_pct_chg: 6.42 },
  { sector_code: 'new_rjkf', name: '软件开发', sector_type: 'industry', stock_count: 230, pct_chg: 3.12, amount: 680e8, lead_stock: '金山办公', lead_ts_code: '688111.SH', lead_pct_chg: 8.15 },
  { sector_code: 'new_txsb', name: '通信设备', sector_type: 'industry', stock_count: 96, pct_chg: 2.45, amount: 520e8, lead_stock: '中际旭创', lead_ts_code: '300308.SZ', lead_pct_chg: 7.31 },
  { sector_code: 'new_qczc', name: '汽车整车', sector_type: 'industry', stock_count: 28, pct_chg: 1.94, amount: 465e8, lead_stock: '比亚迪', lead_ts_code: '002594.SZ', lead_pct_chg: 4.12 },
  { sector_code: 'new_qs', name: '证券', sector_type: 'industry', stock_count: 50, pct_chg: 1.52, amount: 635e8, lead_stock: '东方财富', lead_ts_code: '300059.SZ', lead_pct_chg: 5.08 },
  { sector_code: 'new_xfdz', name: '消费电子', sector_type: 'industry', stock_count: 98, pct_chg: 1.18, amount: 490e8, lead_stock: '立讯精密', lead_ts_code: '002475.SZ', lead_pct_chg: 3.45 },
  { sector_code: 'new_bj', name: '白酒', sector_type: 'industry', stock_count: 20, pct_chg: 0.65, amount: 342e8, lead_stock: '贵州茅台', lead_ts_code: '600519.SH', lead_pct_chg: 1.48 },
  { sector_code: 'new_yy', name: '创新药与医疗', sector_type: 'industry', stock_count: 145, pct_chg: 0.34, amount: 385e8, lead_stock: '恒瑞医药', lead_ts_code: '600276.SH', lead_pct_chg: 2.30 },
  { sector_code: 'new_yh', name: '银行', sector_type: 'industry', stock_count: 42, pct_chg: -0.42, amount: 412e8, lead_stock: '招商银行', lead_ts_code: '600036.SH', lead_pct_chg: 0.32 },
  { sector_code: 'new_dl', name: '电力公用', sector_type: 'industry', stock_count: 86, pct_chg: -0.78, amount: 268e8, lead_stock: '长江电力', lead_ts_code: '600900.SH', lead_pct_chg: -0.25 },
  { sector_code: 'new_mt', name: '煤炭开采', sector_type: 'industry', stock_count: 35, pct_chg: -1.65, amount: 215e8, lead_stock: '中国神华', lead_ts_code: '601088.SH', lead_pct_chg: -0.95 },
  { sector_code: 'new_sy', name: '石油石化', sector_type: 'industry', stock_count: 46, pct_chg: -1.12, amount: 245e8, lead_stock: '中国海油', lead_ts_code: '600938.SH', lead_pct_chg: -0.68 },
  { sector_code: 'new_fdc', name: '房地产开发', sector_type: 'industry', stock_count: 92, pct_chg: -2.08, amount: 298e8, lead_stock: '保利发展', lead_ts_code: '600048.SH', lead_pct_chg: -1.35 },
  { sector_code: 'new_gt', name: '钢铁与有色', sector_type: 'industry', stock_count: 118, pct_chg: -0.58, amount: 332e8, lead_stock: '紫金矿业', lead_ts_code: '601899.SH', lead_pct_chg: 0.92 },
  { sector_code: 'new_jg', name: '国防军工', sector_type: 'industry', stock_count: 132, pct_chg: 1.76, amount: 410e8, lead_stock: '中航沈飞', lead_ts_code: '600760.SH', lead_pct_chg: 3.94 },
]

export const DEMO_MF_RANK_IN: RealtimeMoneyFlowRank[] = [
  { ts_code: '688981.SH', name: '中芯国际', price: 96.4, pct_chg: 9.85, amount: 142.8e8, main_net_inflow: 24.6e8, main_net_pct: 17.22 },
  { ts_code: '300750.SZ', name: '宁德时代', price: 246.5, pct_chg: 6.42, amount: 118.5e8, main_net_inflow: 18.9e8, main_net_pct: 15.95 },
  { ts_code: '300059.SZ', name: '东方财富', price: 24.85, pct_chg: 5.08, amount: 136.2e8, main_net_inflow: 15.4e8, main_net_pct: 11.31 },
  { ts_code: '002594.SZ', name: '比亚迪', price: 298.8, pct_chg: 4.12, amount: 78.4e8, main_net_inflow: 11.2e8, main_net_pct: 14.28 },
  { ts_code: '300308.SZ', name: '中际旭创', price: 148.2, pct_chg: 7.31, amount: 69.5e8, main_net_inflow: 9.8e8, main_net_pct: 14.10 },
  { ts_code: '600519.SH', name: '贵州茅台', price: 1528.0, pct_chg: 1.48, amount: 54.6e8, main_net_inflow: 7.5e8, main_net_pct: 13.73 },
  { ts_code: '002475.SZ', name: '立讯精密', price: 42.15, pct_chg: 3.45, amount: 48.2e8, main_net_inflow: 6.1e8, main_net_pct: 12.66 },
  { ts_code: '688041.SH', name: '海光信息', price: 124.6, pct_chg: 6.24, amount: 52.8e8, main_net_inflow: 5.8e8, main_net_pct: 10.98 },
]

export const DEMO_LIMIT_POOL: LimitPoolItem[] = [
  { trade_date: '20261202', pool: 'zt', ts_code: '688981.SH', name: '中芯国际', price: 96.4, pct_chg: 19.99, amount: 142.8e8, float_mv: 1915e8, turnover_rate: 7.45, industry: '半导体', first_time: '09:42:15', last_time: '09:42:15', seal_amount: 18.6e8, open_times: 0, limit_times: 2, limit_stat: '2/2' },
  { trade_date: '20261202', pool: 'zt', ts_code: '002371.SZ', name: '北方华创', price: 412.5, pct_chg: 10.0, amount: 64.2e8, float_mv: 2180e8, turnover_rate: 3.12, industry: '半导体设备', first_time: '10:08:30', last_time: '10:15:12', seal_amount: 6.8e8, open_times: 1, limit_times: 3, limit_stat: '3/3' },
  { trade_date: '20261202', pool: 'zt', ts_code: '300474.SZ', name: '景嘉微', price: 98.6, pct_chg: 20.0, amount: 38.5e8, float_mv: 342e8, turnover_rate: 11.8, industry: 'GPU芯片', first_time: '09:34:06', last_time: '09:34:06', seal_amount: 4.5e8, open_times: 0, limit_times: 4, limit_stat: '4/4' },
  { trade_date: '20261202', pool: 'zt', ts_code: '002230.SZ', name: '科大讯飞', price: 54.8, pct_chg: 10.01, amount: 52.1e8, float_mv: 1190e8, turnover_rate: 4.52, industry: '人工智能', first_time: '10:31:45', last_time: '10:31:45', seal_amount: 5.2e8, open_times: 0, limit_times: 2, limit_stat: '2/2' },
  { trade_date: '20261202', pool: 'zt', ts_code: '600584.SH', name: '长电科技', price: 43.25, pct_chg: 10.0, amount: 44.6e8, float_mv: 774e8, turnover_rate: 5.95, industry: '封测', first_time: '11:02:18', last_time: '11:18:03', seal_amount: 3.1e8, open_times: 2, limit_times: 1, limit_stat: '1/1' },
  { trade_date: '20261202', pool: 'zt', ts_code: '002463.SZ', name: '沪电股份', price: 46.12, pct_chg: 10.0, amount: 31.8e8, float_mv: 882e8, turnover_rate: 3.68, industry: 'PCB算力', first_time: '13:16:42', last_time: '13:16:42', seal_amount: 2.9e8, open_times: 0, limit_times: 1, limit_stat: '1/1' },
]

export const DEMO_TOP_LIST: TopListItem[] = [
  { trade_date: '20261202', ts_code: '688981.SH', name: '中芯国际', close: 96.4, pct_chg: 19.99, turnover_rate: 7.45, lhb_buy: 21.4e8, lhb_sell: 9.2e8, lhb_net: 12.2e8, lhb_amount: 30.6e8, reason: '有价格涨跌幅限制的日收盘价格涨幅达到15%' },
  { trade_date: '20261202', ts_code: '300474.SZ', name: '景嘉微', close: 98.6, pct_chg: 20.0, turnover_rate: 11.8, lhb_buy: 6.8e8, lhb_sell: 2.9e8, lhb_net: 3.9e8, lhb_amount: 9.7e8, reason: '连续三个交易日内涨幅偏离值累计达到30%' },
  { trade_date: '20261202', ts_code: '002371.SZ', name: '北方华创', close: 412.5, pct_chg: 10.0, turnover_rate: 3.12, lhb_buy: 9.5e8, lhb_sell: 5.1e8, lhb_net: 4.4e8, lhb_amount: 14.6e8, reason: '日涨幅偏离值达到7%的前五只证券' },
  { trade_date: '20261202', ts_code: '300308.SZ', name: '中际旭创', close: 148.2, pct_chg: 7.31, turnover_rate: 4.82, lhb_buy: 7.2e8, lhb_sell: 8.6e8, lhb_net: -1.4e8, lhb_amount: 15.8e8, reason: '日换手率与成交额位居前列（机构席位对决）' },
]

export const DEMO_FLASH_NEWS: FlashNewsItem[] = [
  { datetime: '14:52:10', title: '半导体板块午后持续走强，中芯国际成交额突破140亿元', content: 'A股芯片与半导体设备板块全面领涨，国产算力产业链资金净流入位居全市场首位。', tags: 'A股,半导体', src: 'demo' },
  { datetime: '14:36:45', title: '央行公开市场开展逆回购操作，银行间流动性保持合理充裕', content: 'SHIBOR 隔夜品种小幅下行，市场资金面整体平稳。', tags: '宏观,央行', src: 'demo' },
  { datetime: '14:15:22', title: '新能源产业链景气度回升，头部电池厂排产环比超预期', content: '据产业链调研，12月储能与动力电芯排产延续高位，上游材料价格企稳回升。', tags: '新能源,电池', src: 'demo' },
  { datetime: '13:48:03', title: '港股科技指数午后涨幅扩大至 2.3%，南向资金净买入超 65 亿港元', content: '腾讯控股、美团等权重科技股领涨恒生科技指数。', tags: '港股,南向资金', src: 'demo' },
  { datetime: '13:12:19', title: '沪深两市成交额连续多个交易日突破 1.6 万亿元', content: '市场交投活跃度保持高位，成长风格与硬科技主线占优。', tags: '大盘,成交额', src: 'demo' },
]
