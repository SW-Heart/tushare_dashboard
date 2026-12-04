import { create } from 'zustand'
import type { ApiSnippet, KeyInfo, SymbolItem } from '../types/finance'

export const KEY_STORAGE_NAME = 'tsgw_docs_key' // 与 tushare10000.xyz/docs 共享同一个 localStorage 键
const WATCHLIST_STORAGE = 'tsgw_dash_watchlist_v1'
const THEME_STORAGE = 'tsgw_dash_theme'
const COLOR_SCHEME_STORAGE = 'tsgw_dash_color_scheme'

export const DEFAULT_WATCHLIST: SymbolItem[] = [
  { ts_code: '600519.SH', name: '贵州茅台', market: 'cn', industry: '白酒', cnspell: 'gzmt' },
  { ts_code: '300750.SZ', name: '宁德时代', market: 'cn', industry: '电池', cnspell: 'ndsd' },
  { ts_code: '002594.SZ', name: '比亚迪', market: 'cn', industry: '汽车整车', cnspell: 'byd' },
  { ts_code: '688981.SH', name: '中芯国际', market: 'cn', industry: '半导体', cnspell: 'zxgj' },
  { ts_code: '000001.SZ', name: '平安银行', market: 'cn', industry: '银行', cnspell: 'payh' },
  { ts_code: '601318.SH', name: '中国平安', market: 'cn', industry: '保险', cnspell: 'zgpa' },
  { ts_code: '00700.HK', name: '腾讯控股', market: 'hk', industry: '互联网', cnspell: 'txkg' },
  { ts_code: 'NVDA', name: 'NVIDIA', market: 'us', industry: 'Semiconductors', cnspell: 'nvda' },
  { ts_code: 'AAPL', name: 'Apple', market: 'us', industry: 'Consumer Tech', cnspell: 'aapl' },
  { ts_code: 'BTC-USDT', name: 'Bitcoin', market: 'crypto', industry: 'Crypto', cnspell: 'btc' },
]

export type NavTab = 'stock' | 'screener' | 'market' | 'limit' | 'ai'

interface AppState {
  apiKey: string
  keyInfo: KeyInfo | null
  keyChecking: boolean
  demoMode: boolean
  /** 已通过 Key 校验、进入看板 */
  authed: boolean
  /** 退回 Key 填写页时展示的提示（如 Key 过期） */
  gateMsg: string
  theme: 'dark' | 'light'
  colorScheme: 'cn' | 'intl'
  activeTab: NavTab
  selectedSymbol: SymbolItem
  watchlist: SymbolItem[]
  flashNewsOpen: boolean
  keyModalOpen: boolean
  codeModal: ApiSnippet | null
  recentReqTimestamps: number[]
  /** 从其它页面带到 AI 投研的待发送问题 */
  aiPrefill: string | null

  setApiKey: (key: string) => void
  setKeyInfo: (info: KeyInfo | null) => void
  setKeyChecking: (checking: boolean) => void
  setDemoMode: (demo: boolean) => void
  /** 校验通过：保存 Key 与权限并进入看板 */
  enterDashboard: (key: string, info: KeyInfo) => void
  /** 退出看板回到 Key 填写页；clearKey 时同时清除本地保存的 Key */
  leaveDashboard: (msg?: string, clearKey?: boolean) => void
  toggleTheme: () => void
  toggleColorScheme: () => void
  setActiveTab: (tab: NavTab) => void
  selectSymbol: (sym: SymbolItem) => void
  toggleWatchlist: (sym: SymbolItem) => void
  setFlashNewsOpen: (open: boolean) => void
  setKeyModalOpen: (open: boolean) => void
  openCodeModal: (snippet: ApiSnippet | null) => void
  recordRequest: () => void
  askAi: (prompt: string) => void
  takeAiPrefill: () => string | null
}

function loadInitialKey(): string {
  try {
    return localStorage.getItem(KEY_STORAGE_NAME) || ''
  } catch {
    return ''
  }
}

function loadWatchlist(): SymbolItem[] {
  try {
    const raw = localStorage.getItem(WATCHLIST_STORAGE)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    }
  } catch {
    // ignore
  }
  return DEFAULT_WATCHLIST
}

function loadTheme(): 'dark' | 'light' {
  try {
    const saved = localStorage.getItem(THEME_STORAGE)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    // ignore
  }
  return 'dark'
}

function loadColorScheme(): 'cn' | 'intl' {
  try {
    const saved = localStorage.getItem(COLOR_SCHEME_STORAGE)
    if (saved === 'intl' || saved === 'cn') return saved
  } catch {
    // ignore
  }
  return 'cn'
}

const initialKey = loadInitialKey()

export const useAppStore = create<AppState>((set, get) => ({
  apiKey: initialKey,
  keyInfo: null,
  keyChecking: false,
  demoMode: false,
  authed: false,
  gateMsg: '',
  theme: loadTheme(),
  colorScheme: loadColorScheme(),
  activeTab: 'stock',
  selectedSymbol: DEFAULT_WATCHLIST[0],
  watchlist: loadWatchlist(),
  flashNewsOpen: false,
  keyModalOpen: false,
  codeModal: null,
  recentReqTimestamps: [],
  aiPrefill: null,

  setApiKey: (raw) => {
    const key = raw.trim()
    try {
      if (key) localStorage.setItem(KEY_STORAGE_NAME, key)
      else localStorage.removeItem(KEY_STORAGE_NAME)
    } catch {
      // ignore
    }
    set({ apiKey: key })
  },

  setKeyInfo: (info) => {
    set({
      keyInfo: info,
      demoMode: info?.ok ? false : get().demoMode,
    })
  },

  setKeyChecking: (checking) => set({ keyChecking: checking }),

  setDemoMode: (demo) => set({ demoMode: demo }),

  enterDashboard: (key, info) => {
    get().setApiKey(key)
    set({ keyInfo: info, demoMode: false, authed: true, gateMsg: '', keyModalOpen: false })
  },

  leaveDashboard: (msg = '', clearKey = false) => {
    if (clearKey) get().setApiKey('')
    set({
      authed: false,
      keyInfo: null,
      gateMsg: msg,
      keyModalOpen: false,
      codeModal: null,
      flashNewsOpen: false,
    })
  },

  toggleTheme: () => {
    const next = get().theme === 'dark' ? 'light' : 'dark'
    try {
      localStorage.setItem(THEME_STORAGE, next)
    } catch {
      // ignore
    }
    set({ theme: next })
  },

  toggleColorScheme: () => {
    const next = get().colorScheme === 'cn' ? 'intl' : 'cn'
    try {
      localStorage.setItem(COLOR_SCHEME_STORAGE, next)
    } catch {
      // ignore
    }
    set({ colorScheme: next })
  },

  setActiveTab: (tab) => set({ activeTab: tab }),

  selectSymbol: (sym) => set({ selectedSymbol: sym, activeTab: 'stock' }),

  toggleWatchlist: (sym) => {
    const list = get().watchlist
    const exists = list.some((s) => s.ts_code === sym.ts_code)
    const next = exists ? list.filter((s) => s.ts_code !== sym.ts_code) : [sym, ...list]
    try {
      localStorage.setItem(WATCHLIST_STORAGE, JSON.stringify(next))
    } catch {
      // ignore
    }
    set({ watchlist: next })
  },

  setFlashNewsOpen: (open) => set({ flashNewsOpen: open }),
  setKeyModalOpen: (open) => set({ keyModalOpen: open }),
  openCodeModal: (snippet) => set({ codeModal: snippet }),

  askAi: (prompt) => set({ aiPrefill: prompt, activeTab: 'ai' }),

  takeAiPrefill: () => {
    const p = get().aiPrefill
    if (p !== null) set({ aiPrefill: null })
    return p
  },

  recordRequest: () => {
    const now = Date.now()
    const cutoff = now - 60_000
    const next = [...get().recentReqTimestamps.filter((t) => t > cutoff), now]
    set({ recentReqTimestamps: next })
  },
}))
