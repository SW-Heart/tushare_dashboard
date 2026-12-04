export function formatPrice(v: number | null | undefined, digits = 2): string {
  if (v == null || Number.isNaN(v)) return '—'
  if (v >= 10000) return v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  return v.toFixed(digits)
}

export function formatPct(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return '—'
  const sign = v > 0 ? '+' : ''
  return `${sign}${v.toFixed(2)}%`
}

export function formatAmountCN(v: number | null | undefined, unit: 'yuan' | 'wan' | 'qian' = 'yuan'): string {
  if (v == null || Number.isNaN(v)) return '—'
  let yuan = v
  if (unit === 'wan') yuan = v * 1e4
  if (unit === 'qian') yuan = v * 1e3
  const abs = Math.abs(yuan)
  const sign = yuan < 0 ? '-' : ''
  if (abs >= 1e8) return `${sign}${(abs / 1e8).toFixed(2)}亿`
  if (abs >= 1e4) return `${sign}${(abs / 1e4).toFixed(1)}万`
  return `${sign}${abs.toFixed(0)}`
}

export function formatVolume(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return '—'
  const abs = Math.abs(v)
  if (abs >= 1e8) return `${(v / 1e8).toFixed(2)}亿`
  if (abs >= 1e4) return `${(v / 1e4).toFixed(1)}万`
  return v.toFixed(0)
}

export function formatDateYYYYMMDD(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}${m}${day}`
}

export function daysAgoYYYYMMDD(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return formatDateYYYYMMDD(d)
}

export function daysAgoDateTime(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day} 00:00:00`
}

export function parseTradeTimestamp(dateStr: string): number {
  const s = String(dateStr || '').trim()
  if (/^\d{8}$/.test(s)) {
    const y = Number(s.slice(0, 4))
    const m = Number(s.slice(4, 6)) - 1
    const d = Number(s.slice(6, 8))
    return Date.UTC(y, m, d, 7, 0, 0) // 15:00 CST
  }
  const normalized = s.replace(' ', 'T')
  const t = Date.parse(normalized)
  return Number.isNaN(t) ? Date.now() : t
}

export function formatShortDate(dateStr: string): string {
  const s = String(dateStr || '')
  if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`
  return s
}
