import { useEffect, useRef, useState } from 'react'
import { ArrowRight, BookOpen, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react'
import { fetchKeyInfo } from '../lib/gateway'
import { useAppStore } from '../store/useAppStore'
import { SCOPE_META, type ScopeKey } from '../types/finance'

function BrandMark({ size = 44 }: { size?: number }) {
  return (
    <div
      className="rounded-xl flex items-center justify-center shrink-0"
      style={{ width: size, height: size, backgroundColor: 'var(--accent)', boxShadow: '0 8px 24px -6px rgba(37,99,235,0.55)' }}
    >
      <svg viewBox="0 0 24 24" width={size * 0.55} height={size * 0.55} fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 17l6-6 4 4 8-8" />
      </svg>
    </div>
  )
}

/** 全屏加载状态：校验 Key、首屏数据加载共用 */
export function FullScreenLoader({ title, detail }: { title: string; detail?: string }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center" style={{ backgroundColor: 'var(--bg-page)' }}>
      <div className="flex flex-col items-center gap-5 px-6 text-center">
        <div className="relative">
          <BrandMark size={56} />
          <span
            className="absolute -inset-2 rounded-2xl border-2 animate-spin"
            style={{ borderColor: 'var(--accent-soft)', borderTopColor: 'var(--accent)', animationDuration: '1.1s' }}
          />
        </div>
        <div className="space-y-1.5">
          <div className="text-sm font-semibold">{title}</div>
          {detail && (
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {detail}
            </div>
          )}
        </div>
        <div className="w-48 h-1 rounded-full overflow-hidden relative" style={{ backgroundColor: 'var(--bg-control)' }}>
          <div className="fin-top-progress !absolute !inset-0 !h-full" />
        </div>
      </div>
    </div>
  )
}

/** 进入看板前的 Key 填写页：本地已存 Key 时自动校验，校验通过才进入看板 */
export function KeyGate() {
  const { apiKey, gateMsg, enterDashboard } = useAppStore()
  const [draft, setDraft] = useState(apiKey)
  const [showKey, setShowKey] = useState(false)
  const [errorMsg, setErrorMsg] = useState(gateMsg)
  // 本地已保存 Key 且不是因失效被退回时，打开即自动校验
  const [checking, setChecking] = useState(() => apiKey.startsWith('tsk_') && !gateMsg)
  const autoTried = useRef(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const verify = async (raw: string) => {
    const key = raw.trim()
    if (!key) {
      setErrorMsg('请填入 API Key')
      inputRef.current?.focus()
      return
    }
    if (!key.startsWith('tsk_')) {
      setErrorMsg('API Key 须以 tsk_ 开头')
      inputRef.current?.focus()
      return
    }
    setErrorMsg('')
    setChecking(true)
    try {
      const info = await fetchKeyInfo(key)
      if (info.ok) {
        enterDashboard(key, info)
        return
      }
      setErrorMsg(info.msg ? `Key 校验未通过：${info.msg}` : 'Key 校验未通过，请确认是否过期或拼写错误')
    } catch {
      setErrorMsg('无法连接网关，请检查网络后重试')
    }
    setChecking(false)
    setTimeout(() => inputRef.current?.focus(), 0)
  }

  useEffect(() => {
    if (autoTried.current) return
    autoTried.current = true
    if (apiKey.startsWith('tsk_') && !gateMsg) void verify(apiKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (checking) return <FullScreenLoader title="正在校验 API Key" detail="确认有效期与已开通的数据权限" />

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ backgroundColor: 'var(--bg-page)' }}>
      <div
        className="fin-pop fin-card w-full max-w-md rounded-2xl overflow-hidden"
        style={{ borderColor: 'var(--border-strong)', boxShadow: 'var(--dropdown-shadow)' }}
      >
        <div className="px-6 pt-7 pb-5 flex flex-col items-center text-center gap-3">
          <BrandMark />
          <div>
            <h1 className="text-lg font-semibold">Tushare Pro 数据看板</h1>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              填入你的 API Key 后进入看板
            </p>
          </div>
        </div>

        <form
          className="px-6 pb-6 space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            void verify(draft)
          }}
        >
          <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }} htmlFor="gate-key">
            API Key
          </label>
          <div className="relative">
            <KeyRound className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
            <input
              id="gate-key"
              ref={inputRef}
              autoFocus
              type={showKey ? 'text' : 'password'}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value)
                if (errorMsg) setErrorMsg('')
              }}
              placeholder="tsk_..."
              spellCheck={false}
              autoComplete="off"
              className="fin-input w-full h-11 pl-9 pr-10 rounded-lg text-sm font-mono"
              style={errorMsg ? { borderColor: '#f43f5e' } : undefined}
            />
            <button
              type="button"
              onClick={() => setShowKey(!showKey)}
              className="fin-icon-btn p-1 absolute right-2 top-1/2 -translate-y-1/2"
              aria-label={showKey ? '隐藏 Key' : '显示 Key'}
            >
              {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          {errorMsg &&
            (/过期/.test(errorMsg) ? (
              <p className="text-xs text-red-400">
                Key 已过期，续费后原 Key 立即恢复，无需更换。{' '}
                <a href="/console" target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2" style={{ color: 'var(--accent)' }}>
                  去用户中心自助续费 →
                </a>
              </p>
            ) : (
              <p className="text-xs text-red-400">{errorMsg}</p>
            ))}

          <button type="submit" className="fin-btn-primary w-full h-11 rounded-lg text-sm font-semibold">
            <span>进入看板</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="pt-2 grid grid-cols-2 gap-1.5">
            {(Object.keys(SCOPE_META) as ScopeKey[]).map((sc) => (
              <div key={sc} className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: SCOPE_META[sc].color }} />
                <span className="truncate">{SCOPE_META[sc].name}</span>
              </div>
            ))}
          </div>
          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            看板按 Key 已开通的数据权限展示对应模块。
          </p>
        </form>

        <div
          className="px-6 py-3 border-t flex flex-wrap items-center justify-between gap-2 text-[11px]"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-muted)' }}
        >
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            Key 只保存在本机浏览器
          </span>
          <a href="/docs" className="flex items-center gap-1 hover:underline" style={{ color: 'var(--accent)' }}>
            <BookOpen className="w-3.5 h-3.5" />
            接口文档
          </a>
        </div>
      </div>
    </div>
  )
}
