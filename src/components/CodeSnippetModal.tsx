import { useState } from 'react'
import { Check, Code2, Copy, X } from 'lucide-react'
import { generateCodeSnippets } from '../lib/gateway'
import { useAppStore } from '../store/useAppStore'
import { SCOPE_META } from '../types/finance'
import { SegmentedTabs } from './ui/SegmentedTabs'

const LANG_OPTIONS = [
  { id: 'sdk' as const, label: 'Python (tushare SDK)' },
  { id: 'requests' as const, label: 'Python (requests)' },
  { id: 'curl' as const, label: 'cURL' },
]

export function CodeSnippetModal() {
  const { codeModal, openCodeModal, apiKey } = useAppStore()
  const [lang, setLang] = useState<'sdk' | 'requests' | 'curl'>('sdk')
  const [copied, setCopied] = useState(false)

  if (!codeModal) return null

  const { sdkCode, requestsCode, curlCode } = generateCodeSnippets(codeModal, apiKey)
  const activeCode = lang === 'sdk' ? sdkCode : lang === 'requests' ? requestsCode : curlCode
  const scopeMeta = SCOPE_META[codeModal.scope]

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeCode)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
      onClick={() => openCodeModal(null)}
    >
      <div
        className="fin-pop fin-card w-full max-w-2xl rounded-2xl overflow-hidden"
        style={{ borderColor: 'var(--border-strong)', boxShadow: 'var(--dropdown-shadow)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-5 py-3.5 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Code2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <div className="truncate">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">{codeModal.title}</span>
                <code
                  className="px-1.5 py-0.5 rounded text-[11px] font-mono"
                  style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--accent)' }}
                >
                  {codeModal.apiName}
                </code>
                <span
                  className="px-1.5 py-0.5 rounded text-[10px] font-medium"
                  style={{ backgroundColor: `${scopeMeta.color}20`, color: scopeMeta.color }}
                >
                  {scopeMeta.name}
                </span>
              </div>
              {codeModal.description && (
                <p className="text-xs truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {codeModal.description}
                </p>
              )}
            </div>
          </div>
          <button type="button" onClick={() => openCodeModal(null)} className="fin-icon-btn w-7 h-7">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SegmentedTabs options={LANG_OPTIONS} value={lang} onChange={setLang} size="sm" />
            <button
              type="button"
              onClick={handleCopy}
              className="fin-btn-primary px-3 py-1.5 rounded-lg text-xs font-medium"
              style={copied ? { backgroundColor: '#10b981' } : undefined}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? '已复制代码' : '复制代码'}</span>
            </button>
          </div>

          <pre
            className="p-4 rounded-xl border text-xs font-mono leading-relaxed overflow-x-auto max-h-80"
            style={{
              backgroundColor: 'var(--bg-control)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            {activeCode}
          </pre>

          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            提示：代码已自动代入你当前填写的 API Key 与此图表的实时查询参数，直接复制到本地运行即可获得完全一致的数据。
          </p>
        </div>
      </div>
    </div>
  )
}
