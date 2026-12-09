import Link from 'next/link'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { deltaTone, type GoodDirection } from '@/lib/delta-tone'

export function TapPage({ kicker, title, lede, actions, children }: {
  kicker: string
  title: string
  lede?: React.ReactNode
  actions?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="tap min-h-screen">
      <div className="mx-auto max-w-6xl px-5 pb-16 pt-8 md:px-8">
        <header className="flex flex-col gap-4 border-b border-tap-line pb-6 md:flex-row md:items-end md:justify-between">
          <div className="space-y-2">
            <Kicker>{kicker}</Kicker>
            <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-tap-ink md:text-4xl">{title}</h1>
            {lede && <p className="max-w-2xl text-sm leading-relaxed text-tap-ink-2">{lede}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
        <div className="t-stagger-group space-y-10 pt-8">{children}</div>
      </div>
    </div>
  )
}

export function Kicker({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn('font-mono text-xs font-bold uppercase tracking-[0.14em] text-tap-ink-2', className)}>
      <span aria-hidden className="text-tap-accent">❯ </span>
      {children}
    </p>
  )
}

export function Section({ kicker, title, aside, children, className }: {
  kicker?: string
  title: string
  aside?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <section className={cn('space-y-4', className)}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="space-y-1">
          {kicker && <Kicker>{kicker}</Kicker>}
          <h2 className="text-lg font-bold tracking-[-0.01em] text-tap-ink">{title}</h2>
        </div>
        {aside}
      </div>
      {children}
    </section>
  )
}

export function Hero({ label, value, punch, children }: {
  label: string
  value: string
  punch?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <section aria-label={label} className="space-y-3">
      <p className="text-sm font-medium text-tap-ink-2">{label}</p>
      <p className="text-6xl font-extrabold leading-none tracking-[-0.045em] text-tap-ink md:text-7xl">{value}</p>
      {punch && (
        <p className="text-base font-semibold leading-relaxed text-tap-ink">
          <span className="rounded-[0.22em] bg-tap-accent-wash px-[0.42em] py-[0.1em] [box-decoration-break:clone]">{punch}</span>
        </p>
      )}
      {children}
    </section>
  )
}

export function StatStrip({ items }: { items: Array<{ label: string; value: React.ReactNode; note?: React.ReactNode; href?: string }> }) {
  return (
    <dl className="grid grid-cols-2 border-y border-tap-line md:grid-cols-4">
      {items.map((item, i) => (
        <div
          key={item.label}
          className={cn(
            'relative px-4 py-4 first:pl-0',
            i % 2 === 1 && 'border-l border-tap-line',
            i >= 2 && 'max-md:border-t md:border-l',
            item.href && 'transition-colors hover:[&_dd:first-of-type]:text-tap-accent',
          )}
        >
          <dt className="text-xs font-medium text-tap-ink-2">{item.label}</dt>
          <dd className="mt-1 text-2xl font-bold tracking-[-0.02em] text-tap-ink">
            {item.href ? (
              <Link href={item.href} className="rounded-sm outline-offset-4 after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-tap-accent">
                {item.value}
              </Link>
            ) : item.value}
          </dd>
          {item.note && <dd className="mt-1 text-xs text-tap-ink-2">{item.note}</dd>}
        </div>
      ))}
    </dl>
  )
}

export function LoadError({ what, error }: { what: string; error: unknown }) {
  return (
    <Notice tone="bad" title={`Could not load ${what}`}>
      {error instanceof Error ? error.message : String(error)}. It retries every 30 seconds.
    </Notice>
  )
}

const TONE_CLASS = { good: 'text-tap-good', bad: 'text-tap-bad', neutral: 'text-tap-ink-2' } as const
const TONE_WORD = { good: 'better', bad: 'worse', neutral: '' } as const

export function DeltaNote({ changePct, goodWhen, against }: { changePct: number | undefined; goodWhen: GoodDirection; against: string }) {
  if (changePct === undefined || !Number.isFinite(changePct)) return <span className="text-tap-ink-2">no earlier {against} to compare</span>
  const tone = deltaTone(changePct, goodWhen)
  const Icon = Math.abs(changePct) < 0.5 ? Minus : changePct > 0 ? ArrowUpRight : ArrowDownRight
  const direction = Math.abs(changePct) < 0.5 ? 'flat' : changePct > 0 ? 'up' : 'down'
  return (
    <span className={cn('inline-flex items-center gap-1 font-semibold', TONE_CLASS[tone])}>
      <Icon aria-hidden className="size-4" />
      {direction === 'flat' ? 'flat' : `${direction} ${Math.abs(changePct).toFixed(0)}%`}
      <span className="font-normal text-tap-ink-2">
        {' '}vs {against}{TONE_WORD[tone] && ` (${TONE_WORD[tone]})`}
      </span>
    </span>
  )
}

export function BarList({ rows, format, caption }: {
  rows: Array<{ key: string; label: string; value: number; note?: string; href?: string }>
  format: (n: number) => string
  caption: string
}) {
  const max = Math.max(...rows.map(r => r.value), 0)
  const total = rows.reduce((sum, r) => sum + r.value, 0)
  return (
    <table className="w-full border-collapse text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead className="sr-only">
        <tr><th scope="col">Name</th><th scope="col">Share</th><th scope="col">Value</th></tr>
      </thead>
      <tbody>
        {rows.map(r => {
          const pct = max > 0 ? (r.value / max) * 100 : 0
          return (
            <tr key={r.key} className="border-b border-tap-line last:border-b-0">
              <th scope="row" className="w-[38%] py-2.5 pr-3 text-left font-medium text-tap-ink">
                {r.href ? <Link href={r.href} className="hover:text-tap-accent hover:underline">{r.label}</Link> : r.label}
                {r.note && <span className="block text-xs font-normal text-tap-ink-2">{r.note}</span>}
              </th>
              <td className="py-2.5 pr-3">
                <div className="h-2 overflow-hidden rounded-full bg-tap-sunken">
                  <div className="h-full rounded-full bg-tap-series-1" style={{ width: `${Math.max(pct, 0.75)}%` }} />
                </div>
              </td>
              <td className="w-28 py-2.5 text-right text-tap-ink [font-variant-numeric:tabular-nums]">
                {format(r.value)}
                <span className="ml-2 inline-block w-10 text-xs text-tap-ink-2">{total > 0 ? `${Math.round((r.value / total) * 100)}%` : ''}</span>
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

export function Notice({ tone, title, children, action }: {
  tone: 'warn' | 'bad' | 'info'
  title: string
  children?: React.ReactNode
  action?: React.ReactNode
}) {
  const bar = tone === 'bad' ? 'bg-tap-bad' : tone === 'warn' ? 'bg-tap-warn' : 'bg-tap-accent'
  const label = tone === 'bad' ? 'Needs attention' : tone === 'warn' ? 'Worth a look' : 'Note'
  return (
    <div role="note" className="relative flex flex-col gap-2 overflow-hidden rounded-lg border border-tap-line bg-tap-surface py-4 pl-5 pr-4 sm:flex-row sm:items-center sm:justify-between">
      <span aria-hidden className={cn('absolute inset-y-0 left-0 w-1', bar)} />
      <div className="space-y-1">
        <p className="text-sm font-semibold text-tap-ink">
          <span className="sr-only">{label}: </span>
          {title}
        </p>
        {children && <div className="text-sm text-tap-ink-2">{children}</div>}
      </div>
      {action}
    </div>
  )
}

export function TapLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-sm font-semibold text-tap-accent underline-offset-4 hover:underline">
      {children}
    </Link>
  )
}
