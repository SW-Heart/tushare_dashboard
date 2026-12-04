import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Code2, Newspaper, RefreshCw, Search, X } from 'lucide-react'
import { fetchFlashNews } from '../lib/dataService'
import { useAppStore } from '../store/useAppStore'
import { TopProgressBar } from './ui/LoadingStates'

export function FlashNewsDrawer() {
  const { flashNewsOpen, setFlashNewsOpen, demoMode, keyInfo, openCodeModal } = useAppStore()
  const [keyword, setKeyword] = useState('')
  const scopeSignature = `${demoMode}-${keyInfo?.ok}-${keyInfo?.scopes?.join(',')}`

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['flash_news', keyword, scopeSignature],
    queryFn: () => fetchFlashNews(keyword),
    staleTime: 30_000,
    enabled: flashNewsOpen,
  })

  if (!flashNewsOpen) return null

  const items = data?.items ?? []

  return (
    <aside
      className="fin-pop fixed right-0 top-14 bottom-0 z-40 w-full sm:w-[400px] border-l shadow-2xl flex flex-col backdrop-blur-xl"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-surface) 96%, transparent)',
        borderColor: 'var(--border-strong)',
      }}
    >
      <TopProgressBar active={isFetching} />
      <div
        className="flex items-center justify-between px-4 py-3 border-b"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-amber-500/15 text-amber-400">
            <Newspaper className="w-3.5 h-3.5" />
          </div>
          <span className="text-sm font-semibold">7×24 财经快讯</span>
          {data?.isDemo && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-400 border border-amber-500/20">
              演示
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => refetch()} className="fin-icon-btn p-1.5" title="刷新快讯">
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-blue-400' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() =>
              openCodeModal({
                title: '7×24 财经快讯',
                apiName: 'info_flash_news',
                scope: 'info',
                params: { src: 'sina', limit: 50, ...(keyword ? { keyword } : {}) },
              })
            }
            className="fin-icon-btn p-1.5"
            title="查看 info_flash_news 接口代码"
          >
            <Code2 className="w-3.5 h-3.5 text-blue-400" />
          </button>
          <button type="button" onClick={() => setFlashNewsOpen(false)} className="fin-icon-btn p-1.5">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="px-3.5 py-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="fin-input flex items-center gap-2 px-3 h-8 rounded-lg text-xs">
          <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="过滤关键词，如 半导体、央行、英伟达..."
            className="flex-1 bg-transparent outline-none"
          />
          {keyword && (
            <button type="button" onClick={() => setKeyword('')} className="fin-icon-btn p-0.5">
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* 时间轴样式快讯流 + 骨架屏 */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        {isLoading ? (
          <div className="space-y-3 pl-4 border-l" style={{ borderColor: 'var(--border-subtle)' }}>
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="fin-pill p-3 rounded-xl space-y-2">
                <div className="flex justify-between">
                  <div className="h-3 w-24 rounded fin-shimmer" />
                  <div className="h-3 w-12 rounded fin-shimmer" />
                </div>
                <div className="h-3.5 w-4/5 rounded fin-shimmer" />
                <div className="h-3 w-full rounded fin-shimmer" />
                <div className="h-3 w-2/3 rounded fin-shimmer" />
              </div>
            ))}
          </div>
        ) : (
          <div className="relative pl-4 space-y-3 border-l" style={{ borderColor: 'var(--border-subtle)' }}>
            {items.map((n, idx) => (
              <article key={idx} className="relative group">
                <span
                  className="absolute -left-[21px] top-1.5 w-2.5 h-2.5 rounded-full border-2 transition-colors"
                  style={{
                    backgroundColor: idx === 0 ? 'var(--accent)' : 'var(--bg-surface)',
                    borderColor: idx === 0 ? 'var(--accent)' : 'var(--border-strong)',
                  }}
                />
                <div className="fin-interactive-card p-3 rounded-xl text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-num text-[11px] font-semibold" style={{ color: 'var(--accent)' }}>
                      {n.datetime}
                    </span>
                    {n.tags && (
                      <span
                        className="text-[10px] px-1.5 py-0.5 rounded-md truncate max-w-[140px]"
                        style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-muted)' }}
                      >
                        {n.tags}
                      </span>
                    )}
                  </div>
                  {n.title && <div className="font-semibold leading-snug">{n.title}</div>}
                  <p className="leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {n.content}
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
        {!isLoading && items.length === 0 && (
          <div className="text-center py-12 text-xs" style={{ color: 'var(--text-muted)' }}>
            暂无匹配的快讯数据
          </div>
        )}
      </div>
    </aside>
  )
}
