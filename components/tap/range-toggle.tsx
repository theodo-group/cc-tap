'use client'

import { cn } from '@/lib/utils'

export function RangeToggle<T extends string>({ value, options, onChange, label }: {
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (value: T) => void
  label: string
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg border border-tap-line bg-tap-surface p-0.5">
      {options.map(o => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-tap-accent',
            o.value === value ? 'bg-tap-ink text-tap-page' : 'text-tap-ink-2 hover:bg-tap-sunken hover:text-tap-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
