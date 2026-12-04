import { useEffect, useState } from 'react'
import { CheckCircle2, Eye, EyeOff, KeyRound, Lock, ShieldCheck, Sparkles, X } from 'lucide-react'
import { fetchKeyInfo } from '../lib/gateway'
import { useAppStore } from '../store/useAppStore'
import { SCOPE_META, type ScopeKey } from '../types/finance'

export function KeyConfigModal() {
  const {
    keyModalOpen,
    setKeyModalOpen,
    apiKey,
    setApiKey,
    keyInfo,
    setKeyInfo,
    keyChecking,
    setKeyChecking,
    demoMode,
    setDemoMode,
  } = useAppStore()

  const [draft, setDraft] = useState(apiKey)
  const [showKey, setShowKey] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    if (keyModalOpen) {
      setDraft(apiKey)
      setErrorMsg('')
    }
  }, [keyModalOpen, apiKey])

  if (!keyModalOpen) return null

  const handleVerify = async () => {
    const trimmed = draft.trim()
    if (!trimmed) {
      setApiKey('')
      setKeyInfo(null)
      setDemoMode(true)
      setKeyModalOpen(false)
      return
    }
    if (!trimmed.startsWith('tsk_')) {
      setErrorMsg('网关 API Key 必须以 tsk_ 开头')
      return
    }
    setErrorMsg('')
    setKeyChecking(true)
    try {
      const info = await fetchKeyInfo(trimmed)
      setApiKey(trimmed)
      setKeyInfo(info)
      if (info.ok) {
        setDemoMode(false)
        setKeyModalOpen(false)
      } else {
        setErrorMsg(info.msg || 'Key 校验失败，请确认是否过期或拼写错误')
      }
    } catch {
      setErrorMsg('无法连接网关校验接口，请稍后重试')
    } finally {
      setKeyChecking(false)
    }
  }

  const expiryText = (() => {
    if (!keyInfo?.ok) return ''
    if (!keyInfo.expires_at) return '长期有效'
    const ms = keyInfo.expires_at * 1000
    const left = Math.ceil((ms - Date.now()) / 86_400_000)
    const d = new Date(ms)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}（剩余 ${left} 天）`
  })()

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      onClick={() => setKeyModalOpen(false)}
    >
      <div
        className="fin-pop fin-card w-full max-w-lg rounded-2xl overflow-hidden"
        style={{ borderColor: 'var(--border-strong)', boxShadow: 'var(--dropdown-shadow)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-5 py-4 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">配置网关 API Key</h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                填入 tsk_ 开头的 Key 即刻接入实时金融数据
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setKeyModalOpen(false)}
            className="fin-icon-btn w-7 h-7"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* 输入框 */}
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              内部 API Key（与接口文档页自动共享）
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleVerify()}
                  placeholder="粘贴你的 tsk_... Key"
                  spellCheck={false}
                  autoComplete="off"
                  className="fin-input w-full h-10 pl-3 pr-9 rounded-lg text-sm font-mono"
                  style={errorMsg ? { borderColor: '#f43f5e' } : undefined}
                />
                <button
                  type="button"
                  onClick={() => setShowKey(!showKey)}
                  className="fin-icon-btn p-1 absolute right-2 top-1/2 -translate-y-1/2"
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <button
                type="button"
                disabled={keyChecking}
                onClick={handleVerify}
                className="fin-btn-primary h-10 px-4 rounded-lg text-xs font-semibold"
              >
                {keyChecking && <span className="w-3.5 h-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />}
                <span>{keyChecking ? '校验中...' : '验证并连接'}</span>
              </button>
            </div>
            {errorMsg && <p className="mt-1.5 text-xs text-red-400">{errorMsg}</p>}
          </div>

          {/* 权限状态展示 */}
          <div
            className="rounded-xl p-3.5 border space-y-2.5"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>
                数据权限检测
              </span>
              {keyInfo?.ok ? (
                <span className="text-[11px] font-mono-num text-emerald-400">有效期至 {expiryText}</span>
              ) : (
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  验证后自动识别已开通权限
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(Object.keys(SCOPE_META) as ScopeKey[]).map((sc) => {
                const meta = SCOPE_META[sc]
                const granted = Boolean(keyInfo?.ok && keyInfo.scopes.includes(sc))
                return (
                  <div
                    key={sc}
                    className="flex items-start gap-2 p-2 rounded-lg border text-xs"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: granted ? `${meta.color}55` : 'var(--border-subtle)',
                      opacity: keyInfo?.ok && !granted ? 0.55 : 1,
                    }}
                  >
                    {granted ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: meta.color }} />
                    ) : (
                      <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: 'var(--text-muted)' }} />
                    )}
                    <div className="min-w-0">
                      <div className="font-medium flex items-center gap-1.5">
                        <span>{meta.name}</span>
                        <span className="text-[10px] font-mono opacity-60">{sc}</span>
                      </div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                        {meta.desc}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* 隐私提示与演示模式切换 */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>Key 仅保存在你的本地浏览器，直连 Tushare 网关</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setDemoMode(!demoMode)
                setKeyModalOpen(false)
              }}
              className="fin-btn px-3 py-1.5 rounded-lg text-xs font-medium"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>{demoMode && keyInfo?.ok ? '切回实盘模式' : '使用演示模式体验'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
