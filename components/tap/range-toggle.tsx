'use client'

import { cn } from '@/lib/utils'

export function RangeToggle<T extends string>({ value, options, onChange, label }: {
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (value: T) => void
  label: string
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex h-9 items-center rounded-md bg-muted p-[3px]">
      {options.map(o => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            'inline-flex h-full items-center rounded-md border border-transparent px-2.5 text-sm font-medium whitespace-nowrap outline-none transition-[color,background-color,box-shadow] duration-150 ease focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
            o.value === value
              ? 'bg-background text-foreground shadow-sm dark:border-input dark:bg-input/30'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
