import { useAppStore } from '../store/useAppStore'
import type { ApiSnippet, KeyInfo } from '../types/finance'

const IS_DEV = import.meta.env.DEV
const API_ENDPOINT = IS_DEV ? '/gateway-api' : '/'
const KEYINFO_ENDPOINT = IS_DEV ? '/gateway-keyinfo' : '/docs/keyinfo'
export const PUBLIC_GATEWAY_ORIGIN = IS_DEV ? 'https://tushare10000.xyz' : window.location.origin

export class GatewayError extends Error {
  code: number
  constructor(code: number, message: string) {
    super(message)
    this.name = 'GatewayError'
    this.code = code
  }
}

export async function fetchKeyInfo(token: string): Promise<KeyInfo> {
  const key = token.trim()
  if (!key.startsWith('tsk_')) {
    return { ok: false, msg: 'Key 须以 tsk_ 开头', scopes: [] }
  }
  const resp = await fetch(KEYINFO_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: key }),
  })
  if (!resp.ok) {
    return { ok: false, msg: `服务响应异常 (${resp.status})`, scopes: [] }
  }
  const data = await resp.json()
  return {
    ok: Boolean(data.ok),
    msg: data.msg,
    expires_at: data.expires_at ?? null,
    scopes: Array.isArray(data.scopes) ? data.scopes : [],
  }
}

interface RawGatewayResponse {
  code: number
  msg?: string
  data?: {
    fields: string[]
    items: unknown[][]
    has_more?: boolean
  }
}

// 简单并发队列：最多同时 4 个并发请求，防止页面初始化瞬间触发 40203 频控
let activeCount = 0
const MAX_CONCURRENCY = 4
const pendingQueue: Array<() => void> = []

async function withConcurrencyLimit<T>(task: () => Promise<T>): Promise<T> {
  if (activeCount >= MAX_CONCURRENCY) {
    await new Promise<void>((resolve) => pendingQueue.push(resolve))
  }
  activeCount++
  try {
    return await task()
  } finally {
    activeCount--
    const next = pendingQueue.shift()
    if (next) next()
  }
}

export async function queryGateway<T = Record<string, unknown>>(
  apiName: string,
  params: Record<string, string | number | undefined> = {},
  fields = '',
  explicitToken?: string,
): Promise<T[]> {
  const token = (explicitToken ?? useAppStore.getState().apiKey).trim()
  if (!token.startsWith('tsk_')) {
    throw new GatewayError(40101, '请先填入有效的 tsk_ 开头 API Key')
  }

  const cleanParams: Record<string, string | number> = {}
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') cleanParams[k] = v
  }

  return withConcurrencyLimit(async () => {
    useAppStore.getState().recordRequest()
    const resp = await fetch(API_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_name: apiName,
        token,
        params: cleanParams,
        fields,
      }),
    })
    if (!resp.ok) {
      throw new GatewayError(resp.status, `网络请求失败 (HTTP ${resp.status})`)
    }
    const json: RawGatewayResponse = await resp.json()
    if (json.code !== 0) {
      let friendly = json.msg || '接口调用失败'
      if (json.code === 40101) {
        friendly = /过期/.test(json.msg || '') ? 'Key 已过期，可到用户中心（/console）自助续费' : 'Key 无效、已停用或已过期，请重新填写'
        // Key 在使用中失效（过期 / 被停用）：退回 Key 填写页
        if (useAppStore.getState().authed) useAppStore.getState().leaveDashboard(json.msg || friendly)
      }
      else if (json.code === 40203) friendly = `权限不足或触发频率限制：${json.msg || '请稍后重试或联系管理员开通权限'}`
      throw new GatewayError(json.code, friendly)
    }
    const d = json.data
    if (!d || !Array.isArray(d.fields) || !Array.isArray(d.items)) return []
    const { fields: cols, items } = d
    return items.map((row) => {
      const obj: Record<string, unknown> = {}
      for (let i = 0; i < cols.length; i++) {
        obj[cols[i]] = row[i]
      }
      return obj as T
    })
  })
}

export function generateCodeSnippets(snippet: ApiSnippet, rawKey: string) {
  const key = rawKey.trim() || 'tsk_你的内部key'
  const origin = PUBLIC_GATEWAY_ORIGIN
  const entries = Object.entries(snippet.params).filter(([, v]) => v !== '' && v !== undefined)
  const pyVal = (v: string | number) => (typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "\\'")}'`)
  const argsList = entries.map(([k, v]) => `${k}=${pyVal(v)}`)
  if (snippet.fields) argsList.push(`fields='${snippet.fields}'`)

  const sdkCode = `import tushare as ts

pro = ts.pro_api('${key}')
pro._DataApi__http_url = '${origin}'

df = pro.${snippet.apiName}(${argsList.join(', ')})
print(df.head())`

  const qArgs = [`'${snippet.apiName}'`, ...argsList]
  const requestsCode = `import requests
import pandas as pd

def query(api_name, fields='', **params):
    r = requests.post('${origin}', timeout=30, json={
        'api_name': api_name,
        'token': '${key}',
        'params': params,
        'fields': fields,
    })
    res = r.json()
    if res['code'] != 0:
        raise RuntimeError(res['msg'])
    return pd.DataFrame(res['data']['items'], columns=res['data']['fields'])

df = query(${qArgs.join(', ')})
print(df.head())`

  const body = {
    api_name: snippet.apiName,
    token: key,
    params: snippet.params,
    fields: snippet.fields || '',
  }
  const curlCode = `curl -s -X POST '${origin}' \\
  -H 'Content-Type: application/json' \\
  -d '${JSON.stringify(body)}'`

  return { sdkCode, requestsCode, curlCode }
}
