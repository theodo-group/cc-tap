import Link from 'next/link'
import { cn } from '@/lib/utils'
import { formatAxisValue, niceScale } from '@/lib/chart-scale'

export interface DailyBar {
  date: string
  value: number
}

const LABEL_COUNT = 6
const COLUMN_CLASS = 'group relative flex h-full min-w-0 flex-1 items-end'

function BarColumn({ href, title, children }: { href?: string; title: string; children: React.ReactNode }) {
  if (!href) return <div className={COLUMN_CLASS} title={title}>{children}</div>
  return (
    <Link href={href} tabIndex={-1} className={COLUMN_CLASS} title={`${title}. Open that day's sessions`}>
      {children}
    </Link>
  )
}

function shortDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function DailyBars({ days, marks, format, caption, hrefFor, unitPrefix = '', height = 200 }: {
  days: DailyBar[]
  hrefFor?: (date: string) => string
  marks?: Map<string, string>
  format: (n: number) => string
  caption: string
  unitPrefix?: string
  height?: number
}) {
  const { ticks, max, step } = niceScale(Math.max(0, ...days.map(d => d.value)))
  const labelEvery = Math.max(1, Math.ceil(days.length / LABEL_COUNT))
  const marked = days.filter(d => marks?.has(d.date))

  return (
    <figure className="space-y-3">
      <figcaption className="sr-only">{`${caption}. ${marked.length} marked ${marked.length === 1 ? 'day' : 'days'}. "Show as a table" lists every value.`}</figcaption>
      <div className="flex gap-3 pt-3">
        <div className="relative w-12 shrink-0 text-right text-xs text-tap-ink-2 [font-variant-numeric:tabular-nums]" style={{ height }} aria-hidden>
          {ticks.map(t => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ bottom: `${(t / max) * 100}%` }}>
              {formatAxisValue(t, step, { prefix: unitPrefix })}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div aria-hidden className="relative" style={{ height }}>
            {ticks.map(t => (
              <div
                key={t}
                aria-hidden
                className={cn('absolute inset-x-0 h-px', t === 0 ? 'bg-tap-line-strong' : 'bg-tap-line')}
                style={{ bottom: `${(t / max) * 100}%` }}
              />
            ))}
            <div className="absolute inset-0 flex items-end gap-[2px]">
              {days.map(d => {
                const mark = marks?.get(d.date)
                const pct = max > 0 ? (d.value / max) * 100 : 0
                const title = `${shortDate(d.date)}: ${format(d.value)}${mark ? ` (${mark})` : ''}`
                const href = hrefFor?.(d.date)
                return (
                  <BarColumn key={d.date} href={href} title={title}>
                    <div
                      className={cn(
                        'w-full rounded-t-xs transition-colors',
                        mark ? 'bg-tap-series-1' : 'bg-tap-ink-3',
                        href && (mark ? 'group-hover:bg-tap-series-1/70' : 'group-hover:bg-tap-ink-2'),
                      )}
                      style={{ height: `${Math.max(pct, d.value > 0 ? 1 : 0)}%` }}
                    />
                    {mark && (
                      <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] font-semibold text-tap-ink" style={{ bottom: `calc(${pct}% + 4px)` }}>
                        {mark}
                      </span>
                    )}
                  </BarColumn>
                )
              })}
            </div>
          </div>
          <div className="relative mt-2 h-4 text-xs text-tap-ink-2" aria-hidden>
            {days.map((d, i) => (i % labelEvery === 0 || i === days.length - 1) && (i === days.length - 1 || days.length - 1 - i >= labelEvery / 2) ? (
              <span key={d.date} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${((i + 0.5) / days.length) * 100}%` }}>
                {shortDate(d.date)}
              </span>
            ) : null)}
          </div>
        </div>
      </div>
      <details className="group/table text-sm">
        <summary className="cursor-pointer select-none text-xs font-semibold text-tap-ink-2 hover:text-tap-ink">Show as a table</summary>
        <table className="mt-2 w-full max-w-md text-left text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-tap-line text-xs text-tap-ink-2"><th scope="col" className="py-1 font-medium">Day</th><th scope="col" className="py-1 text-right font-medium">Value</th><th scope="col" className="py-1 pl-4 font-medium">Note</th></tr>
          </thead>
          <tbody>
            {days.map(d => (
              <tr key={d.date} className="border-b border-tap-line/60">
                <td className="py-1">
                  {hrefFor ? <Link href={hrefFor(d.date)} className="text-tap-accent underline-offset-2 hover:underline">{shortDate(d.date)}</Link> : shortDate(d.date)}
                </td>
                <td className="py-1 text-right [font-variant-numeric:tabular-nums]">{format(d.value)}</td>
                <td className="py-1 pl-4 text-tap-ink-2">{marks?.get(d.date) ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
