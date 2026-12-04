import { Building2, Code2, ExternalLink, Globe } from 'lucide-react'
import { formatPrice, formatShortDate } from '../../lib/format'
import { useAppStore } from '../../store/useAppStore'
import type {
  AnnouncementItem,
  HkusCompanyInfo,
  HkusIndicatorInfo,
  HkusRatingInfo,
  SecFilingItem,
  SymbolItem,
} from '../../types/finance'

interface HkusSideCardProps {
  symbol: SymbolItem
  indicator: HkusIndicatorInfo | null
  rating: HkusRatingInfo | null
  isDemo: boolean
}

const pctFmt = (v?: number) => (v != null ? `${(v * 100).toFixed(1)}%` : '—')

export function HkusSideCard({ symbol, indicator, rating, isDemo }: HkusSideCardProps) {
  const { openCodeModal } = useAppStore()
  const totalRatings = rating
    ? rating.strong_buy + rating.buy + rating.hold + rating.sell + rating.strong_sell
    : 0

  const ratingBars = rating
    ? [
        { label: '强买', count: rating.strong_buy, color: '#10b981' },
        { label: '买入', count: rating.buy, color: '#34d399' },
        { label: '持有', count: rating.hold, color: '#f59e0b' },
        { label: '卖出', count: rating.sell, color: '#fb7185' },
        { label: '强卖', count: rating.strong_sell, color: '#e11d48' },
      ]
    : []

  return (
    <div className="flex flex-col h-full justify-between space-y-3">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold">估值指标 & 机构评级</span>
            {isDemo && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-400 border border-amber-500/20">
                演示
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() =>
              openCodeModal({
                title: `${symbol.name} 估值指标与分析师评级`,
                apiName: 'hkus_indicator',
                scope: 'hkus',
                params: { ts_code: symbol.ts_code },
                description: '配合 hkus_rating 可获取完整的华尔街机构评级与目标价分布',
              })
            }
            className="p-1 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5 text-blue-400" />
          </button>
        </div>

        {/* 核心财务估值指标 */}
        <div className="fin-pill p-3 rounded-xl grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs">
          {[
            { label: 'PE (TTM)', val: indicator?.pe_ttm != null ? indicator.pe_ttm.toFixed(1) : '—' },
            { label: '预测 PE (Fwd)', val: indicator?.pe_fwd != null ? indicator.pe_fwd.toFixed(1) : '—' },
            { label: '市净率 PB', val: indicator?.pb != null ? indicator.pb.toFixed(2) : '—' },
            { label: '市销率 PS', val: indicator?.ps_ttm != null ? indicator.ps_ttm.toFixed(2) : '—' },
            { label: 'ROE', val: pctFmt(indicator?.roe) },
            { label: '毛利率', val: pctFmt(indicator?.gross_margin) },
            { label: '营收增速', val: pctFmt(indicator?.revenue_growth) },
            { label: '盈利增速', val: pctFmt(indicator?.earnings_growth) },
          ].map((m) => (
            <div key={m.label}>
              <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                {m.label}
              </div>
              <div className="font-mono-num font-semibold mt-0.5">{m.val}</div>
            </div>
          ))}
        </div>

        {/* 分析师目标价区间 */}
        {indicator?.target_mean != null && (
          <div className="fin-pill p-3 rounded-xl space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <span>机构目标价 ({indicator.analyst_count ?? '—'} 家覆盖)</span>
              {indicator.recommend && (
                <span className="uppercase font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px]">
                  {indicator.recommend}
                </span>
              )}
            </div>
            <div className="flex items-center justify-between font-mono-num pt-1">
              <div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>最低</div>
                <div className="font-semibold">{formatPrice(indicator.target_low)}</div>
              </div>
              <div className="text-center">
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>一致目标价</div>
                <div className="text-sm font-bold text-blue-400">{formatPrice(indicator.target_mean)}</div>
              </div>
              <div className="text-right">
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>最高</div>
                <div className="font-semibold">{formatPrice(indicator.target_high)}</div>
              </div>
            </div>
          </div>
        )}

        {/* 华尔街评级分布条 */}
        {totalRatings > 0 && (
          <div className="fin-pill p-3 rounded-xl space-y-2 text-xs">
            <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
              分析师评级分布（共 {totalRatings} 家）
            </div>
            <div className="space-y-1.5">
              {ratingBars.map((b) => {
                const w = totalRatings > 0 ? Math.round((b.count / totalRatings) * 100) : 0
                return (
                  <div key={b.label} className="flex items-center gap-2 text-[11px]">
                    <span className="w-8 shrink-0" style={{ color: 'var(--text-secondary)' }}>
                      {b.label}
                    </span>
                    <div className="flex-1 h-2 rounded-full overflow-hidden bg-slate-500/15">
                      <div className="h-full rounded-full" style={{ width: `${w}%`, backgroundColor: b.color }} />
                    </div>
                    <span className="w-6 text-right font-mono-num" style={{ color: 'var(--text-muted)' }}>
                      {b.count}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

interface HkusBottomSectionProps {
  symbol: SymbolItem
  company: HkusCompanyInfo | null
  hkAnnouncements: AnnouncementItem[]
  secFilings: SecFilingItem[]
  isDemo: boolean
}

export function HkusBottomSection({
  symbol,
  company,
  hkAnnouncements,
  secFilings,
  isDemo,
}: HkusBottomSectionProps) {
  const { openCodeModal } = useAppStore()
  const isHK = symbol.market === 'hk'

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* 左：公司概况 */}
      <div className="lg:col-span-6 fin-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-400" />
            <h3 className="text-sm font-semibold tracking-tight">公司概况与主营业务</h3>
            {isDemo && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-400 border border-amber-500/20">
                演示
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() =>
              openCodeModal({
                title: `${symbol.name} 公司概况`,
                apiName: 'hkus_company',
                scope: 'hkus',
                params: { ts_code: symbol.ts_code },
              })
            }
            className="fin-pill flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Code2 className="w-3.5 h-3.5 text-blue-400" />
            <span>API</span>
          </button>
        </div>

        {company ? (
          <div className="space-y-3 text-xs">
            <div className="flex flex-wrap gap-2">
              {company.exchange && (
                <span className="fin-pill px-2 py-0.5 rounded-md font-mono-num">{company.exchange}</span>
              )}
              {company.sector && (
                <span className="px-2 py-0.5 rounded-md" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
                  {company.sector}
                </span>
              )}
              {company.industry && <span className="fin-pill px-2 py-0.5 rounded-md">{company.industry}</span>}
              {company.employees != null && (
                <span className="fin-pill px-2 py-0.5 rounded-md font-mono-num">
                  员工 {company.employees.toLocaleString()}
                </span>
              )}
              {company.website && (
                <a
                  href={company.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="fin-pill inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-blue-400 hover:underline"
                >
                  <Globe className="w-3 h-3" />
                  <span>官网</span>
                </a>
              )}
            </div>
            <p className="leading-relaxed line-clamp-6" style={{ color: 'var(--text-secondary)' }}>
              {company.business_summary || '暂无详细业务简介'}
            </p>
          </div>
        ) : (
          <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            暂无该公司概况数据（需开通 hkus 权限）
          </div>
        )}
      </div>

      {/* 右：港股公告 / 美股 SEC 文件 */}
      <div className="lg:col-span-6 fin-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold tracking-tight">
            {isHK ? '港交所上市公司公告 (HKEX)' : '美股 SEC 官方披露文件 (EDGAR)'}
          </h3>
          <button
            type="button"
            onClick={() =>
              openCodeModal({
                title: isHK ? `${symbol.name} 港股公告` : `${symbol.name} 美股 SEC 文件`,
                apiName: isHK ? 'info_hk_announcement' : 'info_sec_filing',
                scope: 'info',
                params: { ts_code: symbol.ts_code, limit: 15 },
              })
            }
            className="fin-pill flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Code2 className="w-3.5 h-3.5 text-blue-400" />
            <span>API</span>
          </button>
        </div>

        <div className="space-y-1.5 max-h-60 overflow-y-auto">
          {isHK ? (
            hkAnnouncements.length > 0 ? (
              hkAnnouncements.slice(0, 6).map((a, idx) => (
                <a
                  key={idx}
                  href={a.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="fin-interactive-card flex items-start justify-between gap-2 p-2.5 rounded-xl text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium line-clamp-1">{a.title}</div>
                    <div className="font-mono-num text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                      {formatShortDate(a.ann_date)}
                    </div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-45" />
                </a>
              ))
            ) : (
              <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                暂无近期港股公告（实盘模式需开通 info 权限）
              </div>
            )
          ) : secFilings.length > 0 ? (
            secFilings.slice(0, 6).map((f, idx) => (
              <a
                key={idx}
                href={f.url}
                target="_blank"
                rel="noopener noreferrer"
                className="fin-pill flex items-center justify-between gap-2 p-2.5 rounded-xl text-xs hover:border-blue-500/45 transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="px-2 py-0.5 rounded-md font-mono-num font-bold text-[11px] shrink-0"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    {f.form}
                  </span>
                  <div className="min-w-0">
                    <div className="font-medium truncate">{f.description}</div>
                    <div className="font-mono-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      披露日 {formatShortDate(f.filing_date)}
                    </div>
                  </div>
                </div>
                <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-45" />
              </a>
            ))
          ) : (
            <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              暂无近期 SEC 披露文件（实盘模式需开通 info 权限）
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
