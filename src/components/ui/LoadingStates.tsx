export function TopProgressBar({ active }: { active: boolean }) {
  if (!active) return null
  return <div className="fin-top-progress" aria-hidden="true" />
}

export function TableSkeleton({ rows = 8, cols = 7 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-2 py-2">
      <div className="grid gap-3 pb-2 border-b" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, borderColor: 'var(--border-subtle)' }}>
        {Array.from({ length: cols }).map((_, i) => (
          <div key={`h-${i}`} className="h-3 rounded fin-shimmer opacity-70" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div
          key={`r-${r}`}
          className="grid gap-3 py-2 border-b items-center"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, borderColor: 'var(--border-subtle)' }}
        >
          {Array.from({ length: cols }).map((__, c) => (
            <div
              key={`c-${c}`}
              className="h-3.5 rounded-md fin-shimmer"
              style={{ width: c === 0 ? '85%' : c === cols - 1 ? '70%' : `${60 + ((r * 17 + c * 23) % 35)}%` }}
            />
          ))}
        </div>
      ))}
    </div>
  )
}

export function KlineSkeletonOverlay({ label }: { label: string }) {
  const barHeights = [34, 48, 42, 60, 52, 72, 64, 58, 76, 82, 68, 54, 62, 78, 86, 70, 62, 74, 80, 66]
  return (
    <div
      className="absolute inset-0 z-10 flex flex-col justify-between p-5 backdrop-blur-[2px]"
      style={{ backgroundColor: 'color-mix(in srgb, var(--bg-surface) 84%, transparent)' }}
    >
      {/* 模拟顶部 OHLC 图例骨架 */}
      <div className="flex items-center gap-3">
        <div className="h-3 w-24 rounded fin-shimmer" />
        <div className="h-3 w-16 rounded fin-shimmer" />
        <div className="h-3 w-16 rounded fin-shimmer" />
        <div className="h-3 w-20 rounded fin-shimmer" />
      </div>

      {/* 居中精致状态胶囊 + 背景模拟K线轮廓 */}
      <div className="relative flex-1 flex items-end justify-between gap-2 px-4 py-8">
        {barHeights.map((h, i) => (
          <div key={i} className="flex-1 flex flex-col items-center justify-end h-full">
            <div className="w-[1.5px] h-3 fin-shimmer opacity-50" />
            <div className="w-full max-w-[14px] rounded-[2px] fin-shimmer opacity-45" style={{ height: `${h}%` }} />
            <div className="w-[1.5px] h-3 fin-shimmer opacity-50" />
          </div>
        ))}

        <div className="absolute inset-0 flex items-center justify-center">
          <div
            className="fin-card px-4 py-2.5 rounded-xl flex items-center gap-2.5 text-xs font-medium"
            style={{ boxShadow: 'var(--dropdown-shadow)' }}
          >
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-blue-500" />
            </span>
            <span style={{ color: 'var(--text-primary)' }}>{label}</span>
          </div>
        </div>
      </div>

      {/* 底部时间轴骨架 */}
      <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="h-2.5 w-16 rounded fin-shimmer" />
        <div className="h-2.5 w-16 rounded fin-shimmer" />
        <div className="h-2.5 w-16 rounded fin-shimmer" />
        <div className="h-2.5 w-16 rounded fin-shimmer" />
      </div>
    </div>
  )
}

export function ChipsSkeleton() {
  const widths = [18, 28, 42, 65, 84, 92, 76, 58, 70, 88, 62, 44, 30, 16]
  return (
    <div className="flex-1 flex flex-col space-y-3 py-1">
      <div className="fin-pill p-3 rounded-xl space-y-2.5">
        <div className="flex justify-between">
          <div className="h-3 w-24 rounded fin-shimmer" />
          <div className="h-3.5 w-14 rounded fin-shimmer" />
        </div>
        <div className="h-2 w-full rounded-full fin-shimmer" />
        <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="h-3 w-full rounded fin-shimmer" />
          <div className="h-3 w-full rounded fin-shimmer" />
          <div className="h-3 w-full rounded fin-shimmer" />
        </div>
      </div>
      <div className="flex-1 flex flex-col justify-between gap-1.5 px-2 py-2">
        {widths.map((w, i) => (
          <div key={i} className="flex items-center gap-2">
            <div className="h-2.5 w-10 rounded fin-shimmer shrink-0 opacity-60" />
            <div className="h-2.5 rounded-r fin-shimmer" style={{ width: `${w}%` }} />
          </div>
        ))}
      </div>
    </div>
  )
}

export function TreemapSkeleton() {
  return (
    <div className="grid grid-cols-12 grid-rows-6 gap-2 h-[400px] p-1">
      <div className="col-span-5 row-span-4 rounded-xl fin-shimmer" />
      <div className="col-span-4 row-span-3 rounded-xl fin-shimmer" />
      <div className="col-span-3 row-span-2 rounded-xl fin-shimmer" />
      <div className="col-span-3 row-span-2 rounded-xl fin-shimmer" />
      <div className="col-span-4 row-span-3 rounded-xl fin-shimmer" />
      <div className="col-span-5 row-span-2 rounded-xl fin-shimmer" />
      <div className="col-span-3 row-span-2 rounded-xl fin-shimmer" />
    </div>
  )
}

export function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2 cursor-pointer select-none group"
    >
      <span
        className="relative inline-flex h-4.5 w-8 items-center rounded-full transition-colors duration-150 border"
        style={{
          backgroundColor: checked ? 'var(--accent)' : 'var(--bg-control)',
          borderColor: checked ? 'var(--accent)' : 'var(--border-strong)',
        }}
      >
        <span
          className="inline-block h-3 w-3 rounded-full bg-white shadow transition-transform duration-150"
          style={{
            transform: checked ? 'translateX(15px)' : 'translateX(2px)',
          }}
        />
      </span>
      <span className="text-[11px] transition-colors group-hover:text-[var(--text-primary)]" style={{ color: 'var(--text-secondary)' }}>
        {label}
      </span>
    </button>
  )
}
