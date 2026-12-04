import { useEffect, useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { KeyRound, Sparkles } from 'lucide-react'
import { CodeSnippetModal } from './components/CodeSnippetModal'
import { FlashNewsDrawer } from './components/FlashNewsDrawer'
import { KeyConfigModal } from './components/KeyConfigModal'
import { SymbolSearchModal } from './components/SymbolSearchModal'
import { TopBar } from './components/TopBar'
import { WatchlistSidebar } from './components/WatchlistSidebar'
import { LimitAndLhbView } from './components/views/LimitAndLhbView'
import { MarketOverviewView } from './components/views/MarketOverviewView'
import { ScreenerView } from './components/views/ScreenerView'
import { StockTerminalView } from './components/views/StockTerminalView'
import { fetchKeyInfo } from './lib/gateway'
import { useAppStore } from './store/useAppStore'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

function DashboardShell() {
  const {
    apiKey,
    demoMode,
    keyInfo,
    setKeyInfo,
    setKeyChecking,
    setKeyModalOpen,
    theme,
    colorScheme,
    activeTab,
  } = useAppStore()
  const [searchOpen, setSearchOpen] = useState(false)

  // 同步深浅色主题与涨跌配色方案到 HTML 根节点
  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', theme === 'dark')
    root.setAttribute('data-color-scheme', colorScheme)
  }, [theme, colorScheme])

  // 页面加载时若浏览器已存有 tsk_ Key，自动校验权限
  useEffect(() => {
    if (!apiKey.startsWith('tsk_')) return
    let cancelled = false
    setKeyChecking(true)
    fetchKeyInfo(apiKey)
      .then((info) => {
        if (!cancelled) setKeyInfo(info)
      })
      .catch(() => {
        // 离线或网络异常时不打断演示体验
      })
      .finally(() => {
        if (!cancelled) setKeyChecking(false)
      })
    return () => {
      cancelled = true
    }
  }, [apiKey, setKeyChecking, setKeyInfo])

  // 全局快捷键：Cmd/Ctrl + K 打开搜股框
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className="min-h-screen flex flex-col">
      <TopBar onOpenSearch={() => setSearchOpen(true)} />

      {/* 演示模式顶部友好引导条 */}
      {demoMode && (
        <div
          className="px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{
            backgroundColor: 'rgba(245, 158, 11, 0.1)',
            borderColor: 'rgba(245, 158, 11, 0.25)',
          }}
        >
          <div className="flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>
              当前为<strong>演示模式</strong>（展示模拟金融数据）。粘贴你的{' '}
              <code className="font-mono px-1 py-0.5 rounded bg-black/15">tsk_...</code> Key
              即可实时解锁全市场 A股 / 港美股 / 实时盘口 / 筹码分布 / 龙虎榜数据。
            </span>
          </div>
          <button
            type="button"
            onClick={() => setKeyModalOpen(true)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold text-white cursor-pointer"
            style={{ backgroundColor: '#d97706' }}
          >
            <KeyRound className="w-3 h-3" />
            <span>立即填入 Key</span>
          </button>
        </div>
      )}

      {/* Key 无效提醒 */}
      {!demoMode && keyInfo && !keyInfo.ok && (
        <div className="px-4 py-2 border-b bg-rose-500/10 border-rose-500/25 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-300">
          <span>API Key 校验未通过：{keyInfo.msg || '请检查是否过期'}（当前已自动展示演示数据）</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => useAppStore.getState().setDemoMode(true)}
              className="opacity-80 hover:opacity-100 cursor-pointer"
            >
              继续体验演示模式
            </button>
            <button
              type="button"
              onClick={() => setKeyModalOpen(true)}
              className="underline font-semibold cursor-pointer text-rose-200"
            >
              更换新 Key
            </button>
          </div>
        </div>
      )}

      {/* 主体区：左侧自选 + 右侧工作台 */}
      <div className="flex flex-1 min-w-0">
        <WatchlistSidebar onOpenSearch={() => setSearchOpen(true)} />
        <main className="flex-1 min-w-0 p-3 md:p-4 max-w-[1680px] mx-auto w-full">
          {activeTab === 'stock' && <StockTerminalView />}
          {activeTab === 'screener' && <ScreenerView />}
          {activeTab === 'market' && <MarketOverviewView />}
          {activeTab === 'limit' && <LimitAndLhbView />}
        </main>
      </div>

      {/* 抽屉与弹窗 */}
      <FlashNewsDrawer />
      <KeyConfigModal />
      <CodeSnippetModal />
      <SymbolSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <DashboardShell />
    </QueryClientProvider>
  )
}
