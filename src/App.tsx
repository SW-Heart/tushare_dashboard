import { useEffect, useState } from 'react'
import { QueryClient, QueryClientProvider, useIsFetching } from '@tanstack/react-query'
import { CodeSnippetModal } from './components/CodeSnippetModal'
import { FlashNewsDrawer } from './components/FlashNewsDrawer'
import { KeyConfigModal } from './components/KeyConfigModal'
import { FullScreenLoader, KeyGate } from './components/KeyGate'
import { SymbolSearchModal } from './components/SymbolSearchModal'
import { TopBar } from './components/TopBar'
import { WatchlistSidebar } from './components/WatchlistSidebar'
import { LimitAndLhbView } from './components/views/LimitAndLhbView'
import { MarketOverviewView } from './components/views/MarketOverviewView'
import { ScreenerView } from './components/views/ScreenerView'
import { StockTerminalView } from './components/views/StockTerminalView'
import { AiResearchView } from './components/views/AiResearchView'
import { useAppStore } from './store/useAppStore'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

// 首屏加载：至少展示 MIN_MS，首批请求全部返回即进入；最长 MAX_MS 后不再遮挡
const BOOT_MIN_MS = 700
const BOOT_MAX_MS = 10_000

function useBootLoading() {
  const fetching = useIsFetching()
  const [booting, setBooting] = useState(true)
  const [minDone, setMinDone] = useState(false)

  useEffect(() => {
    const a = setTimeout(() => setMinDone(true), BOOT_MIN_MS)
    const b = setTimeout(() => setBooting(false), BOOT_MAX_MS)
    return () => {
      clearTimeout(a)
      clearTimeout(b)
    }
  }, [])

  useEffect(() => {
    if (booting && minDone && fetching === 0) setBooting(false)
  }, [booting, minDone, fetching])

  return { booting, fetching }
}

function DashboardShell() {
  const { activeTab } = useAppStore()
  const [searchOpen, setSearchOpen] = useState(false)
  const { booting, fetching } = useBootLoading()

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

      {/* 主体区：左侧自选 + 右侧工作台 */}
      <div className="flex flex-1 min-w-0">
        <WatchlistSidebar onOpenSearch={() => setSearchOpen(true)} />
        <main className="flex-1 min-w-0 p-3 md:p-4 max-w-[1680px] mx-auto w-full">
          {activeTab === 'stock' && <StockTerminalView />}
          {activeTab === 'screener' && <ScreenerView />}
          {activeTab === 'market' && <MarketOverviewView />}
          {activeTab === 'limit' && <LimitAndLhbView />}
          {activeTab === 'ai' && <AiResearchView />}
        </main>
      </div>

      {/* 抽屉与弹窗 */}
      <FlashNewsDrawer />
      <KeyConfigModal />
      <CodeSnippetModal />
      <SymbolSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />

      {booting && (
        <FullScreenLoader
          title="正在加载看板数据"
          detail={fetching > 0 ? `正在拉取行情与因子数据（${fetching} 项进行中）` : '准备中…'}
        />
      )}
    </div>
  )
}

export default function App() {
  const { authed, theme, colorScheme } = useAppStore()

  // 同步深浅色主题与涨跌配色方案到 HTML 根节点
  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', theme === 'dark')
    root.setAttribute('data-color-scheme', colorScheme)
  }, [theme, colorScheme])

  // 退出 / Key 失效时清空缓存，避免下一个 Key 看到上一个 Key 的数据
  useEffect(() => {
    if (!authed) queryClient.clear()
  }, [authed])

  return (
    <QueryClientProvider client={queryClient}>
      {authed ? <DashboardShell /> : <KeyGate />}
    </QueryClientProvider>
  )
}
