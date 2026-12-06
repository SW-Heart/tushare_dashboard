import { useEffect, useState } from 'react'
import {
  Activity,
  BarChart3,
  BookOpen,
  Filter,
  Flame,
  KeyRound,
  Moon,
  Newspaper,
  Search,
  Sparkles,
  Sun,
  TrendingUp,
  UserRound,
} from 'lucide-react'
import { PUBLIC_GATEWAY_ORIGIN } from '../lib/gateway'
import { useAppStore, type NavTab } from '../store/useAppStore'
import { SegmentedTabs } from './ui/SegmentedTabs'

interface TopBarProps {
  onOpenSearch: () => void
}

const NAV_OPTIONS = [
  { id: 'stock' as NavTab, label: '个股终端', icon: <TrendingUp className="w-3.5 h-3.5 shrink-0" /> },
  { id: 'screener' as NavTab, label: '因子选股', icon: <Filter className="w-3.5 h-3.5 shrink-0" /> },
  { id: 'market' as NavTab, label: '市场全景', icon: <BarChart3 className="w-3.5 h-3.5 shrink-0" /> },
  { id: 'limit' as NavTab, label: '打板龙虎榜', icon: <Flame className="w-3.5 h-3.5 shrink-0" /> },
]

export function TopBar({ onOpenSearch }: TopBarProps) {
  const {
    activeTab,
    setActiveTab,
    keyInfo,
    keyChecking,
    demoMode,
    theme,
    toggleTheme,
    colorScheme,
    toggleColorScheme,
    flashNewsOpen,
    setFlashNewsOpen,
    setKeyModalOpen,
    recentReqTimestamps,
  } = useAppStore()

  const [rpm, setRpm] = useState(0)

  useEffect(() => {
    const update = () => {
      const cutoff = Date.now() - 60_000
      setRpm(useAppStore.getState().recentReqTimestamps.filter((t) => t > cutoff).length)
    }
    update()
    const id = setInterval(update, 3000)
    return () => clearInterval(id)
  }, [recentReqTimestamps])

  const isConnected = !demoMode && keyInfo?.ok

  return (
    <header
      className="sticky top-0 z-30 h-14 border-b backdrop-blur-md flex items-center gap-2.5 px-3 md:px-4 select-none"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-surface) 92%, transparent)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* 品牌标识 */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center text-white shadow-sm"
          style={{ background: 'linear-gradient(135deg, #2563eb, #3b82f6)' }}
        >
          <TrendingUp className="w-4 h-4" strokeWidth={2.5} />
        </div>
        <div className="hidden sm:flex flex-col leading-tight">
          <span className="font-semibold text-sm tracking-tight">Tushare Pro 看板</span>
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            量化指标可视化工作台
          </span>
        </div>
      </div>

      {/* 主导航：统一 SegmentedTabs */}
      <SegmentedTabs
        options={NAV_OPTIONS}
        value={activeTab}
        onChange={setActiveTab}
        size="sm"
        className="ml-1 md:ml-2 shrink-0"
      />

      {/* 全局搜股按钮 */}
      <button
        type="button"
        onClick={onOpenSearch}
        className="fin-input flex items-center gap-2 h-8 px-2.5 rounded-lg text-xs cursor-pointer flex-1 min-w-[136px] max-w-[260px] ml-1"
        style={{ color: 'var(--text-muted)' }}
      >
        <Search className="w-3.5 h-3.5 shrink-0 opacity-75" />
        <span className="truncate">搜代码 / 名称 / 拼音</span>
        <kbd
          className="hidden xl:inline-flex items-center ml-auto px-1.5 py-0.5 text-[10px] font-mono rounded border shrink-0"
          style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)' }}
        >
          ⌘K
        </kbd>
      </button>

      {/* 右侧状态与工具栏 */}
      <div className="ml-auto flex items-center gap-1.5 shrink-0">
        {isConnected && (
          <div
            className="hidden xl:flex items-center gap-1.5 px-2 h-8 rounded-lg text-[11px] font-mono-num border whitespace-nowrap"
            title="近 60 秒 API 请求次数（用于关注限流配额）"
            style={{
              backgroundColor: 'var(--bg-control)',
              borderColor: 'var(--border-subtle)',
              color: rpm > 25 ? '#f59e0b' : 'var(--text-muted)',
            }}
          >
            <Activity className="w-3 h-3 shrink-0" />
            <span>{rpm} req/m</span>
          </div>
        )}

        {/* API Key 状态按钮 */}
        <button
          type="button"
          onClick={() => setKeyModalOpen(true)}
          className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer active:scale-[0.98]"
          style={
            isConnected
              ? {
                  backgroundColor: 'rgba(16, 185, 129, 0.12)',
                  borderColor: 'rgba(16, 185, 129, 0.35)',
                  color: '#10b981',
                }
              : {
                  backgroundColor: 'rgba(245, 158, 11, 0.12)',
                  borderColor: 'rgba(245, 158, 11, 0.35)',
                  color: '#f59e0b',
                }
          }
          onMouseEnter={(e) => {
            e.currentTarget.style.filter = 'brightness(1.12)'
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.filter = 'none'
          }}
        >
          {keyChecking ? (
            <span className="w-3 h-3 rounded-full border-2 border-current border-t-transparent animate-spin" />
          ) : isConnected ? (
            <KeyRound className="w-3.5 h-3.5" />
          ) : (
            <Sparkles className="w-3.5 h-3.5" />
          )}
          <span className="hidden sm:inline">
            {keyChecking
              ? '校验中...'
              : isConnected
                ? `实盘模式 · ${keyInfo.scopes.length} 权限`
                : '演示模式 · 填入 Key'}
          </span>
        </button>

        {/* 7x24 快讯抽屉开关 */}
        <button
          type="button"
          onClick={() => setFlashNewsOpen(!flashNewsOpen)}
          title="7×24 财经快讯"
          className={`h-8 px-2.5 rounded-lg text-xs font-medium ${flashNewsOpen ? 'fin-chip-active border flex items-center gap-1 cursor-pointer' : 'fin-btn'}`}
        >
          <Newspaper className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">快讯</span>
        </button>

        {/* 红涨绿跌 / 绿涨红跌 */}
        <button
          type="button"
          onClick={toggleColorScheme}
          title={colorScheme === 'cn' ? '当前：红涨绿跌（点击切国际绿涨红跌）' : '当前：绿涨红跌（点击切A股红涨绿跌）'}
          className="fin-btn hidden md:inline-flex h-8 px-2 rounded-lg text-[11px] font-medium"
        >
          <span className="text-up font-bold">涨</span>
          <span className="opacity-35">/</span>
          <span className="text-down font-bold">跌</span>
        </button>

        {/* 深浅色主题 */}
        <button
          type="button"
          onClick={toggleTheme}
          title={theme === 'dark' ? '切换浅色主题' : '切换深色金融主题'}
          className="fin-btn w-8 h-8 rounded-lg"
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>

        {/* 用户中心：查看有效期、在线续费 */}
        <a
          href={`${PUBLIC_GATEWAY_ORIGIN}/console`}
          target="_blank"
          rel="noopener noreferrer"
          title="用户中心：查看有效期、在线续费"
          className="fin-btn inline-flex h-8 px-2 rounded-lg text-xs font-medium gap-1"
        >
          <UserRound className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">用户中心</span>
        </a>

        {/* 跳转官方接口文档 */}
        <a
          href={`${PUBLIC_GATEWAY_ORIGIN}/docs#/`}
          target="_blank"
          rel="noopener noreferrer"
          title="打开 Tushare 网关完整接口文档"
          className="fin-btn hidden sm:inline-flex w-8 h-8 rounded-lg"
        >
          <BookOpen className="w-3.5 h-3.5" />
        </a>
      </div>
    </header>
  )
}
