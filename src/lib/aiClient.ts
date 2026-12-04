// 投研助手 / 大模型 API 客户端：/ai/info 查询模型与额度，/ai/chat 以 SSE 流式返回分析过程与结果
const IS_DEV = import.meta.env.DEV
const AI_BASE = IS_DEV ? '/gateway-ai' : '/ai'

export interface AiModel {
  id: string
  name: string
  vendor: string
  desc: string
  available: boolean
  unavailable_reason: string
}

export interface AiInfo {
  ok: boolean
  msg?: string
  models: AiModel[]
  default_model: string
  used_today: number
  daily_limit: number
}

export async function fetchAiInfo(token: string): Promise<AiInfo> {
  const resp = await fetch(`${AI_BASE}/info`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  })
  if (!resp.ok) throw new Error(`服务响应异常 (${resp.status})`)
  const d = await resp.json()
  return { models: [], default_model: '', used_today: 0, daily_limit: 0, ...d }
}

export type AiEvent =
  | { type: 'meta'; model: string; model_name: string }
  | { type: 'step'; step: number }
  | { type: 'text'; delta: string }
  | { type: 'text_end' }
  | { type: 'tool_start'; id: string; name: string; label: string; args: Record<string, unknown> }
  | { type: 'tool_end'; id: string; ok: boolean; summary: string; ms: number }
  | { type: 'usage'; prompt: number; completion: number }
  | { type: 'done'; steps: number; tools: number; data_calls: number; prompt: number; completion: number; seconds: number }
  | { type: 'error'; message: string; code?: string }

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

/** 发起一次分析，逐个回调事件；返回时流已结束。网络/HTTP 错误以 error 事件回调。 */
export async function streamResearch(
  opts: { token: string; model: string; messages: ChatTurn[]; signal: AbortSignal },
  onEvent: (e: AiEvent) => void,
): Promise<void> {
  let resp: Response
  try {
    resp = await fetch(`${AI_BASE}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: opts.token, model: opts.model, messages: opts.messages }),
      signal: opts.signal,
    })
  } catch (e) {
    if ((e as Error).name === 'AbortError') return
    onEvent({ type: 'error', message: '无法连接投研服务，请检查网络后重试' })
    return
  }
  if (!resp.ok || !resp.body) {
    let msg = `请求失败 (HTTP ${resp.status})`
    try {
      const j = await resp.json()
      if (j?.error) msg = typeof j.error === 'string' ? j.error : j.error.message || msg
      else if (j?.msg) msg = j.msg
    } catch {
      // 非 JSON（如网关整体不可用时 nginx 返回的提示）
    }
    onEvent({ type: 'error', message: msg })
    return
  }
  const reader = resp.body.getReader()
  const decoder = new TextDecoder()
  let buf = ''
  let gotDone = false
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buf += decoder.decode(value, { stream: true })
      let idx: number
      while ((idx = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, idx)
        buf = buf.slice(idx + 2)
        let event = 'message'
        const data: string[] = []
        for (const line of block.split('\n')) {
          if (line.startsWith('event:')) event = line.slice(6).trim()
          else if (line.startsWith('data:')) data.push(line.slice(5).trim())
        }
        if (!data.length) continue
        try {
          const payload = JSON.parse(data.join('\n'))
          if (event === 'done') gotDone = true
          onEvent({ type: event, ...payload } as AiEvent)
        } catch {
          // 忽略坏块
        }
      }
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return
    onEvent({ type: 'error', message: '连接中断，分析未完成，可点击重试' })
    return
  }
  if (!gotDone && !opts.signal.aborted) onEvent({ type: 'error', message: '连接中断，分析未完成，可点击重试' })
}
