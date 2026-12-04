import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUp,
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Code2,
  Copy,
  Download,
  Loader2,
  Lock,
  MessageSquarePlus,
  PanelLeft,
  RotateCcw,
  Square,
  Trash2,
  Wrench,
} from 'lucide-react'
import { CustomSelect } from '../ui/CustomSelect'
import { Markdown } from '../ai/Markdown'
import { ApiAccessModal } from '../ai/ApiAccessModal'
import { fetchAiInfo, streamResearch, type AiEvent, type AiInfo, type ChatTurn } from '../../lib/aiClient'
import { useAppStore } from '../../store/useAppStore'

// ---------------------------------------------------------------- 数据结构与本地存储

interface ToolItem {
  kind: 'tool'
  id: string
  name: string
  label: string
  args: Record<string, unknown>
  status: 'running' | 'ok' | 'error'
  summary?: string
  ms?: number
}
interface NoteItem {
  kind: 'note'
  text: string
}
type ProcessItem = ToolItem | NoteItem

interface AiMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  process?: ProcessItem[]
  model?: string
  modelName?: string
  status?: 'streaming' | 'done' | 'error' | 'stopped'
  error?: string
  stats?: { seconds: number; tools: number; tokens: number }
  createdAt: number
}

interface AiThread {
  id: string
  title: string
  messages: AiMessage[]
  updatedAt: number
}

const THREADS_KEY = 'tsgw_ai_threads_v1'
const MODEL_KEY = 'tsgw_ai_model'
const MAX_THREADS = 40

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)

function loadThreads(): AiThread[] {
  try {
    const raw = localStorage.getItem(THREADS_KEY)
    const list = raw ? (JSON.parse(raw) as AiThread[]) : []
    // 上次未完成的流（页面被关掉）标记为已中断
    return list.map((t) => ({
      ...t,
      messages: t.messages.map((m) =>
        m.status === 'streaming' ? { ...m, status: 'stopped' as const, error: '页面关闭，分析中断' } : m,
      ),
    }))
  } catch {
    return []
  }
}

function saveThreads(list: AiThread[]) {
  try {
    localStorage.setItem(THREADS_KEY, JSON.stringify(list.slice(0, MAX_THREADS)))
  } catch {
    // 超出存储配额时丢弃最旧的一半再试
    try {
      localStorage.setItem(THREADS_KEY, JSON.stringify(list.slice(0, Math.floor(MAX_THREADS / 2))))
    } catch {
      // ignore
    }
  }
}

function fmtTokens(n: number) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`
  if (n >= 1e3) return `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}K`
  return String(n)
}

function argSummary(args: Record<string, unknown>) {
  const parts: string[] = []
  for (const [k, v] of Object.entries(args || {})) {
    if (v === '' || v === undefined || v === null) continue
    if (k === 'params' && typeof v === 'object') {
      parts.push(
        Object.entries(v as Record<string, unknown>)
          .map(([a, b]) => `${a}=${String(b)}`)
          .join(' '),
      )
    } else parts.push(typeof v === 'object' ? JSON.stringify(v) : String(v))
  }
  return parts.join(' · ').slice(0, 80)
}

// ---------------------------------------------------------------- 子组件

function ProcessPanel({ items, running }: { items: ProcessItem[]; running: boolean }) {
  const [open, setOpen] = useState(running)
  useEffect(() => {
    if (running) setOpen(true)
  }, [running])
  const tools = items.filter((x): x is ToolItem => x.kind === 'tool')
  if (!items.length) return null
  const done = tools.filter((t) => t.status !== 'running').length
  return (
    <div className="rounded-xl border text-xs" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center gap-2 px-3 py-2 cursor-pointer"
        style={{ color: 'var(--text-secondary)' }}
      >
        {running ? <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" /> : <Wrench className="w-3.5 h-3.5" />}
        <span className="font-medium">{running ? '正在研究' : '研究过程'}</span>
        <span style={{ color: 'var(--text-muted)' }}>
          调用 {tools.length} 个数据工具{running && tools.length ? `（已完成 ${done}）` : ''}
        </span>
        <span className="ml-auto">{open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}</span>
      </button>
      {open && (
        <div className="px-3 pb-2.5 space-y-1.5 border-t pt-2" style={{ borderColor: 'var(--border-subtle)' }}>
          {items.map((it, i) =>
            it.kind === 'note' ? (
              <div key={i} className="leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {it.text}
              </div>
            ) : (
              <div key={it.id} className="flex items-center gap-2 min-w-0">
                {it.status === 'running' ? (
                  <Loader2 className="w-3 h-3 shrink-0 animate-spin text-cyan-400" />
                ) : it.status === 'ok' ? (
                  <Check className="w-3 h-3 shrink-0 text-emerald-400" />
                ) : (
                  <CircleAlert className="w-3 h-3 shrink-0 text-amber-400" />
                )}
                <span className="font-medium shrink-0" style={{ color: 'var(--text-secondary)' }}>
                  {it.label}
                </span>
                <span className="font-mono truncate" style={{ color: 'var(--text-muted)' }}>
                  {argSummary(it.args)}
                </span>
                <span className="ml-auto shrink-0 font-mono-num" style={{ color: it.status === 'error' ? '#f59e0b' : 'var(--text-muted)' }}>
                  {it.status === 'error' ? it.summary : it.ms !== undefined ? `${(it.ms / 1000).toFixed(1)}s` : ''}
                </span>
              </div>
            ),
          )}
        </div>
      )}
    </div>
  )
}

function AssistantMessage({ msg, onRetry, isLast }: { msg: AiMessage; onRetry: () => void; isLast: boolean }) {
  const [copied, setCopied] = useState(false)
  const running = msg.status === 'streaming'
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(msg.content)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // ignore
    }
  }
  const download = () => {
    const blob = new Blob([msg.content], { type: 'text/markdown;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `投研报告-${new Date(msg.createdAt).toISOString().slice(0, 10)}.md`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  return (
    <div className="flex gap-3">
      <div className="w-7 h-7 rounded-lg shrink-0 flex items-center justify-center" style={{ backgroundColor: 'rgba(6,182,212,0.14)', color: '#06b6d4' }}>
        <Bot className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0 space-y-2.5">
        <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>
            投研助手
          </span>
          {msg.modelName && <span className="fin-pill px-1.5 py-0.5 rounded">{msg.modelName}</span>}
        </div>
        {msg.process && <ProcessPanel items={msg.process} running={running && !msg.content} />}
        {msg.content ? (
          <Markdown text={msg.content} streaming={running} />
        ) : running && !msg.process?.length ? (
          <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> 正在理解问题…
          </div>
        ) : null}
        {msg.error && (
          <div className="flex flex-wrap items-center gap-2 text-xs px-3 py-2 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/25">
            <CircleAlert className="w-3.5 h-3.5 shrink-0" />
            <span className="flex-1 min-w-0">{msg.error}</span>
            {isLast && (
              <button type="button" onClick={onRetry} className="flex items-center gap-1 font-semibold cursor-pointer hover:underline">
                <RotateCcw className="w-3 h-3" /> 重试
              </button>
            )}
          </div>
        )}
        {!running && msg.content && (
          <div className="flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <button type="button" onClick={copy} className="fin-icon-btn px-1.5 py-1 gap-1 flex items-center" title="复制 Markdown">
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
            <button type="button" onClick={download} className="fin-icon-btn px-1.5 py-1" title="下载 .md">
              <Download className="w-3.5 h-3.5" />
            </button>
            {isLast && (
              <button type="button" onClick={onRetry} className="fin-icon-btn px-1.5 py-1" title="重新生成">
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
            {msg.stats && (
              <span className="ml-1.5 font-mono-num">
                {msg.stats.seconds}s · {msg.stats.tools} 次取数 · {fmtTokens(msg.stats.tokens)} tokens
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- 主视图

export function AiResearchView() {
  const { apiKey, keyInfo, selectedSymbol, takeAiPrefill, aiPrefill } = useAppStore()
  const hasScope = Boolean(keyInfo?.ok && keyInfo.scopes.includes('ai'))

  const [threads, setThreads] = useState<AiThread[]>(loadThreads)
  const [activeId, setActiveId] = useState<string | null>(() => loadThreads()[0]?.id ?? null)
  const [input, setInput] = useState('')
  const [info, setInfo] = useState<AiInfo | null>(null)
  const [model, setModel] = useState(() => localStorage.getItem(MODEL_KEY) || '')
  const [sidebar, setSidebar] = useState(() => window.innerWidth >= 1024)
  const [apiOpen, setApiOpen] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const stickRef = useRef(true)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const active = threads.find((t) => t.id === activeId) || null
  const busy = Boolean(active?.messages.some((m) => m.status === 'streaming'))

  const refreshInfo = useCallback(() => {
    if (!hasScope) return
    fetchAiInfo(apiKey)
      .then((d) => {
        if (!d.ok) return
        setInfo(d)
        setModel((cur) => {
          const ok = d.models.find((m) => m.id === cur && m.available)
          return ok ? cur : d.models.find((m) => m.id === d.default_model && m.available)?.id || d.models.find((m) => m.available)?.id || d.default_model
        })
      })
      .catch(() => {})
  }, [apiKey, hasScope])

  useEffect(() => {
    refreshInfo()
  }, [refreshInfo])

  useEffect(() => {
    if (model) localStorage.setItem(MODEL_KEY, model)
  }, [model])

  useEffect(() => {
    saveThreads(threads)
  }, [threads])

  // 自动滚到底（用户上滑查看时不打扰）
  useEffect(() => {
    const el = scrollRef.current
    if (el && stickRef.current) el.scrollTop = el.scrollHeight
  }, [threads, activeId])

  const updateMsg = useCallback((threadId: string, msgId: string, fn: (m: AiMessage) => AiMessage) => {
    setThreads((list) =>
      list.map((t) =>
        t.id !== threadId ? t : { ...t, updatedAt: Date.now(), messages: t.messages.map((m) => (m.id === msgId ? fn(m) : m)) },
      ),
    )
  }, [])

  const run = useCallback(
    async (threadId: string, history: ChatTurn[]) => {
      const aMsg: AiMessage = { id: uid(), role: 'assistant', content: '', process: [], status: 'streaming', createdAt: Date.now() }
      setThreads((list) => list.map((t) => (t.id === threadId ? { ...t, messages: [...t.messages, aMsg], updatedAt: Date.now() } : t)))
      stickRef.current = true
      const ctrl = new AbortController()
      abortRef.current = ctrl
      let current = ''
      const onEvent = (e: AiEvent) => {
        switch (e.type) {
          case 'meta':
            updateMsg(threadId, aMsg.id, (m) => ({ ...m, model: e.model, modelName: e.model_name }))
            break
          case 'text':
            current += e.delta
            updateMsg(threadId, aMsg.id, (m) => ({ ...m, content: current }))
            break
          case 'text_end': {
            const note = current.trim()
            current = ''
            updateMsg(threadId, aMsg.id, (m) => ({
              ...m,
              content: '',
              process: note ? [...(m.process || []), { kind: 'note', text: note }] : m.process,
            }))
            break
          }
          case 'tool_start':
            updateMsg(threadId, aMsg.id, (m) => ({
              ...m,
              process: [...(m.process || []), { kind: 'tool', id: e.id, name: e.name, label: e.label, args: e.args, status: 'running' }],
            }))
            break
          case 'tool_end':
            updateMsg(threadId, aMsg.id, (m) => ({
              ...m,
              process: (m.process || []).map((p) =>
                p.kind === 'tool' && p.id === e.id ? { ...p, status: e.ok ? 'ok' : 'error', summary: e.summary, ms: e.ms } : p,
              ),
            }))
            break
          case 'done':
            updateMsg(threadId, aMsg.id, (m) => ({
              ...m,
              status: 'done',
              stats: { seconds: e.seconds, tools: e.data_calls, tokens: e.prompt + e.completion },
            }))
            break
          case 'error':
            updateMsg(threadId, aMsg.id, (m) => ({ ...m, status: 'error', error: e.message }))
            break
        }
      }
      await streamResearch({ token: apiKey, model, messages: history, signal: ctrl.signal }, onEvent)
      if (ctrl.signal.aborted) {
        updateMsg(threadId, aMsg.id, (m) => (m.status === 'streaming' ? { ...m, status: 'stopped', error: '已停止' } : m))
      } else {
        updateMsg(threadId, aMsg.id, (m) => (m.status === 'streaming' ? { ...m, status: 'done' } : m))
      }
      abortRef.current = null
      refreshInfo()
    },
    [apiKey, model, refreshInfo, updateMsg],
  )

  const historyOf = (msgs: AiMessage[]): ChatTurn[] =>
    msgs
      .filter((m) => m.role === 'user' || (m.content && m.status === 'done'))
      .map((m) => ({ role: m.role, content: m.content }))

  const send = useCallback(
    (text: string) => {
      const q = text.trim()
      if (!q || busy || !model) return
      const uMsg: AiMessage = { id: uid(), role: 'user', content: q, createdAt: Date.now() }
      let tid = activeId
      let prior: AiMessage[] = []
      if (!active) {
        tid = uid()
        const t: AiThread = { id: tid, title: q.slice(0, 40), messages: [uMsg], updatedAt: Date.now() }
        setThreads((list) => [t, ...list].slice(0, MAX_THREADS))
        setActiveId(tid)
      } else {
        prior = active.messages
        setThreads((list) => {
          const t = list.find((x) => x.id === tid)!
          return [{ ...t, messages: [...t.messages, uMsg], updatedAt: Date.now() }, ...list.filter((x) => x.id !== tid)]
        })
      }
      setInput('')
      void run(tid!, historyOf([...prior, uMsg]))
    },
    [active, activeId, busy, model, run],
  )

  const retry = () => {
    if (!active || busy) return
    const msgs = [...active.messages]
    while (msgs.length && msgs[msgs.length - 1].role === 'assistant') msgs.pop()
    if (!msgs.length) return
    setThreads((list) => list.map((t) => (t.id === active.id ? { ...t, messages: msgs } : t)))
    void run(active.id, historyOf(msgs))
  }

  const stop = () => abortRef.current?.abort()

  const newThread = () => {
    if (busy) return
    setActiveId(null)
    setInput('')
    setTimeout(() => inputRef.current?.focus(), 0)
  }

  const removeThread = (id: string) => {
    if (busy && id === activeId) return
    setThreads((list) => list.filter((t) => t.id !== id))
    if (id === activeId) setActiveId(null)
  }

  // 从个股终端「AI 分析」带过来的问题：开新会话直接发送
  useEffect(() => {
    if (aiPrefill === null || !model || !hasScope || busy) return
    const p = takeAiPrefill()
    if (!p) return
    setActiveId(null)
    setTimeout(() => {
      const uMsg: AiMessage = { id: uid(), role: 'user', content: p, createdAt: Date.now() }
      const tid = uid()
      setThreads((list) => [{ id: tid, title: p.slice(0, 40), messages: [uMsg], updatedAt: Date.now() }, ...list].slice(0, MAX_THREADS))
      setActiveId(tid)
      void run(tid, [{ role: 'user', content: p }])
    }, 0)
  }, [aiPrefill, model, hasScope, busy, takeAiPrefill, run])

  const suggestions = useMemo(() => {
    const s = selectedSymbol
    const isCrypto = s.market === 'crypto'
    return [
      isCrypto ? '今天 A 股表现如何？主线板块、资金面和后市怎么看' : `深度分析 ${s.name}（${s.ts_code}），现在值得买吗？`,
      '今天 A 股表现如何？主线板块、资金面和后市怎么看',
      '对比宁德时代和比亚迪的基本面与估值，哪个更值得配置？',
      '最新的 CPI、PPI 和社融数据说明了什么？对 A 股意味着什么',
      '白酒行业里哪些公司估值处于历史低位且 ROE 高于 20%？',
      '英伟达（NVDA）最新财报解读与估值判断',
    ].filter((x, i, a) => a.indexOf(x) === i).slice(0, 5)
  }, [selectedSymbol])

  const modelOptions = useMemo(
    () =>
      (info?.models || []).map((m) => ({
        value: m.id,
        label: m.available ? m.name : `${m.name}（暂不可用）`,
        meta: m.desc ? `${m.vendor} · ${m.desc}` : m.vendor,
      })),
    [info],
  )

  if (!hasScope) {
    return (
      <div className="fin-card rounded-2xl p-10 flex flex-col items-center text-center gap-3">
        <div className="w-12 h-12 rounded-xl flex items-center justify-center" style={{ backgroundColor: 'rgba(6,182,212,0.14)', color: '#06b6d4' }}>
          <Lock className="w-5 h-5" />
        </div>
        <h2 className="text-base font-semibold">AI 投研未开通</h2>
        <p className="text-sm max-w-md" style={{ color: 'var(--text-muted)' }}>
          你的 Key 还没有「AI 投研」权限。开通后可使用投研助手（自动取数、生成专业研报），并可用同一个 Key 调用大模型 API。请联系管理员开通。
        </p>
      </div>
    )
  }

  const used = info?.used_today ?? 0
  const limit = info?.daily_limit || 1
  const usedPct = Math.min(100, (used / limit) * 100)
  const selectedModel = info?.models.find((m) => m.id === model)

  return (
    <div className="flex gap-3 h-[calc(100vh-88px)] min-h-[520px]">
      {/* 会话列表 */}
      {sidebar && (
        <aside className="fin-card rounded-2xl w-60 shrink-0 flex flex-col overflow-hidden max-lg:absolute max-lg:z-30 max-lg:h-[calc(100vh-96px)] max-lg:shadow-2xl">
          <div className="p-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
            <button type="button" onClick={newThread} disabled={busy} className="fin-btn w-full h-9 rounded-lg text-xs font-semibold">
              <MessageSquarePlus className="w-4 h-4" />
              <span>新的研究</span>
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
            {threads.length === 0 && (
              <p className="text-[11px] text-center py-6" style={{ color: 'var(--text-muted)' }}>
                暂无历史会话
              </p>
            )}
            {threads.map((t) => (
              <div
                key={t.id}
                onClick={() => !busy && setActiveId(t.id)}
                className={`group flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs cursor-pointer ${t.id === activeId ? 'fin-chip-active' : 'hover:bg-[var(--bg-hover)]'}`}
              >
                <span className="flex-1 truncate">{t.title}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    removeThread(t.id)
                  }}
                  className="opacity-0 group-hover:opacity-70 hover:!opacity-100 p-0.5 cursor-pointer"
                  title="删除会话"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
          <div className="p-3 border-t text-[11px] space-y-1.5" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
            <div className="flex justify-between">
              <span>今日 AI 用量</span>
              <span className="font-mono-num">
                {fmtTokens(used)} / {fmtTokens(limit)}
              </span>
            </div>
            <div className="h-1 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-control)' }}>
              <div className="h-full rounded-full" style={{ width: `${usedPct}%`, backgroundColor: usedPct > 85 ? '#f59e0b' : '#06b6d4' }} />
            </div>
          </div>
        </aside>
      )}

      {/* 对话区 */}
      <section className="fin-card rounded-2xl flex-1 min-w-0 flex flex-col overflow-hidden">
        <header className="flex items-center gap-2 px-3 py-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <button type="button" onClick={() => setSidebar(!sidebar)} className="fin-icon-btn w-8 h-8" title="会话列表">
            <PanelLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="text-sm font-semibold truncate">{active?.title || 'AI 投研助手'}</div>
            <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
              自动调取行情、财务、估值、资金、研报与资讯数据，生成专业研究结论
            </div>
          </div>
          <div className="ml-auto flex items-center gap-2 shrink-0">
            <CustomSelect value={model} options={modelOptions} onChange={setModel} placeholder="选择模型" className="w-44" />
            <button type="button" onClick={() => setApiOpen(true)} className="fin-btn h-8 px-2.5 rounded-lg text-xs font-medium" title="用同一个 Key 调用大模型 API">
              <Code2 className="w-3.5 h-3.5 text-blue-400" />
              <span className="hidden md:inline">模型 API</span>
            </button>
          </div>
        </header>

        <div
          ref={scrollRef}
          onScroll={(e) => {
            const el = e.currentTarget
            stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
          }}
          className="flex-1 overflow-y-auto"
        >
          {!active ? (
            <div className="max-w-2xl mx-auto px-4 py-10 md:py-16 flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-2xl flex items-center justify-center mb-4" style={{ background: 'linear-gradient(135deg,#06b6d4,#2563eb)', boxShadow: '0 10px 30px -10px rgba(6,182,212,.6)' }}>
                <Bot className="w-6 h-6 text-white" />
              </div>
              <h2 className="text-lg font-semibold">今天想研究什么？</h2>
              <p className="text-xs mt-1.5 mb-6 max-w-md" style={{ color: 'var(--text-muted)' }}>
                个股深度、业绩点评、同业对比、行业与宏观、盘面复盘。助手会按你的 Key 权限自动取数，并给出有依据的结论。
              </p>
              <div className="grid sm:grid-cols-2 gap-2 w-full text-left">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => send(s)}
                    disabled={!model}
                    className="fin-interactive-card fin-card rounded-xl px-3.5 py-3 text-xs leading-relaxed cursor-pointer"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto px-4 py-5 space-y-6">
              {active.messages.map((m, i) =>
                m.role === 'user' ? (
                  <div key={m.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-tr-md px-3.5 py-2.5 text-sm whitespace-pre-wrap" style={{ backgroundColor: 'var(--accent-soft)' }}>
                      {m.content}
                    </div>
                  </div>
                ) : (
                  <AssistantMessage key={m.id} msg={m} onRetry={retry} isLast={i === active.messages.length - 1} />
                ),
              )}
            </div>
          )}
        </div>

        {/* 输入区 */}
        <div className="p-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="max-w-3xl mx-auto">
            <div className="fin-input rounded-xl flex items-end gap-2 p-2" style={{ height: 'auto' }}>
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    send(input)
                  }
                }}
                rows={1}
                placeholder={busy ? '分析进行中…' : '问一个投研问题，Enter 发送，Shift+Enter 换行'}
                className="flex-1 resize-none bg-transparent outline-none text-sm px-1.5 py-1.5 max-h-40 min-h-[36px]"
                style={{ fieldSizing: 'content' } as React.CSSProperties}
              />
              {busy ? (
                <button type="button" onClick={stop} className="fin-btn w-9 h-9 rounded-lg shrink-0" title="停止">
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => send(input)}
                  disabled={!input.trim() || !model}
                  className="fin-btn-primary w-9 h-9 rounded-lg shrink-0"
                  title="发送"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="flex justify-between mt-1.5 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              <span>{selectedModel ? `${selectedModel.name} · ${selectedModel.vendor}` : ''}</span>
              <span>内容由 AI 基于公开数据生成，仅供研究参考，不构成投资建议</span>
            </div>
          </div>
        </div>
      </section>

      {apiOpen && <ApiAccessModal models={info?.models || []} onClose={() => setApiOpen(false)} />}
    </div>
  )
}
