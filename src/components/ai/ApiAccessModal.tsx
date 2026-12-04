import { useState } from 'react'
import { Check, Copy, Eye, EyeOff, X } from 'lucide-react'
import { PUBLIC_GATEWAY_ORIGIN } from '../../lib/gateway'
import type { AiModel } from '../../lib/aiClient'
import { useAppStore } from '../../store/useAppStore'

type Lang = 'python' | 'curl' | 'node'

/** 大模型 API 接入说明：OpenAI 兼容，base_url = <域名>/v1，api_key = 同一个 tsk_ Key */
export function ApiAccessModal({ models, onClose }: { models: AiModel[]; onClose: () => void }) {
  const apiKey = useAppStore((s) => s.apiKey)
  const [show, setShow] = useState(false)
  const [lang, setLang] = useState<Lang>('python')
  const [copied, setCopied] = useState('')
  const base = `${PUBLIC_GATEWAY_ORIGIN}/v1`
  const key = show ? apiKey : `${apiKey.slice(0, 8)}••••••••`
  const model = models.find((m) => m.available)?.id || 'claude-opus-5.5'

  const code: Record<Lang, string> = {
    python: `from openai import OpenAI

client = OpenAI(base_url="${base}", api_key="${key}")

resp = client.chat.completions.create(
    model="${model}",
    messages=[{"role": "user", "content": "用三句话总结贵州茅台的商业模式"}],
    stream=True,
)
for chunk in resp:
    print(chunk.choices[0].delta.content or "", end="")`,
    node: `import OpenAI from "openai";

const client = new OpenAI({ baseURL: "${base}", apiKey: "${key}" });

const resp = await client.chat.completions.create({
  model: "${model}",
  messages: [{ role: "user", content: "用三句话总结贵州茅台的商业模式" }],
});
console.log(resp.choices[0].message.content);`,
    curl: `curl ${base}/chat/completions \\
  -H "Authorization: Bearer ${key}" \\
  -H "Content-Type: application/json" \\
  -d '{"model": "${model}", "messages": [{"role": "user", "content": "你好"}]}'`,
  }

  const copy = async (text: string, tag: string) => {
    try {
      await navigator.clipboard.writeText(text.replaceAll(key, apiKey))
      setCopied(tag)
      setTimeout(() => setCopied(''), 1500)
    } catch {
      // ignore
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs" onClick={onClose}>
      <div
        className="fin-pop fin-card w-full max-w-2xl max-h-[88vh] rounded-2xl overflow-hidden flex flex-col"
        style={{ borderColor: 'var(--border-strong)', boxShadow: 'var(--dropdown-shadow)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <div>
            <h2 className="text-sm font-semibold">大模型 API</h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              OpenAI 兼容接口，用同一个 Key 调用，任何支持 OpenAI 协议的 SDK / 工具都能直接接入
            </p>
          </div>
          <button type="button" onClick={onClose} className="fin-icon-btn w-7 h-7">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
            {[
              ['Base URL', base, 'base'],
              ['API Key', key, 'key'],
            ].map(([label, val, tag]) => (
              <div key={tag} className="rounded-lg border px-3 py-2" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}>
                <div className="flex items-center justify-between" style={{ color: 'var(--text-muted)' }}>
                  <span>{label}</span>
                  <span className="flex items-center gap-1">
                    {tag === 'key' && (
                      <button type="button" onClick={() => setShow(!show)} className="fin-icon-btn p-0.5">
                        {show ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    )}
                    <button type="button" onClick={() => copy(val, tag)} className="fin-icon-btn p-0.5">
                      {copied === tag ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </span>
                </div>
                <div className="font-mono mt-1 truncate">{val}</div>
              </div>
            ))}
          </div>

          <div>
            <div className="flex items-center gap-1 mb-2">
              {(['python', 'node', 'curl'] as Lang[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  className={`px-2.5 py-1 rounded-md text-xs cursor-pointer ${lang === l ? 'fin-chip-active' : 'fin-chip'}`}
                >
                  {l === 'python' ? 'Python' : l === 'node' ? 'Node.js' : 'cURL'}
                </button>
              ))}
              <button type="button" onClick={() => copy(code[lang], 'code')} className="fin-btn ml-auto px-2.5 py-1 rounded-md text-xs">
                {copied === 'code' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>复制代码</span>
              </button>
            </div>
            <pre className="text-[11.5px] leading-relaxed font-mono rounded-lg p-3.5 overflow-x-auto" style={{ backgroundColor: 'var(--bg-control)', border: '1px solid var(--border-subtle)' }}>
              {code[lang]}
            </pre>
          </div>

          <div>
            <div className="text-xs font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>
              可用模型（model 参数填 ID）
            </div>
            <div className="rounded-lg border overflow-hidden text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
              {models.map((m) => (
                <div key={m.id} className="flex items-center gap-3 px-3 py-2 border-b last:border-b-0" style={{ borderColor: 'var(--border-subtle)', opacity: m.available ? 1 : 0.5 }}>
                  <span className="w-36 shrink-0 font-medium">{m.name}</span>
                  <code className="font-mono shrink-0" style={{ color: 'var(--text-secondary)' }}>
                    {m.id}
                  </code>
                  <span className="ml-auto truncate text-right" style={{ color: 'var(--text-muted)' }}>
                    {m.available ? [m.vendor, m.desc].filter(Boolean).join(' · ') : '暂不可用'}
                  </span>
                </div>
              ))}
            </div>
            <p className="text-[11px] mt-2" style={{ color: 'var(--text-muted)' }}>
              用量计入 Key 的每日 AI 额度（北京时间 0 点重置）；支持流式输出与工具调用（function calling）。
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
