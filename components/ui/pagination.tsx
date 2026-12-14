'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { pageBounds, pageItems } from '@/lib/pagination'
import { pluralize } from '@/lib/decode'
import { cn } from '@/lib/utils'

interface Props {
  page: number
  pageSize: number
  itemCount: number
  noun: string
  nounPlural?: string
  onPageChange: (page: number) => void
  className?: string
}

export function Pagination({ page, pageSize, itemCount, noun, nounPlural, onPageChange, className }: Props) {
  const pageCount = Math.ceil(itemCount / pageSize)
  if (pageCount <= 1) return null
  const { first, last } = pageBounds(page, pageSize, itemCount)

  return (
    <nav
      aria-label="Pagination"
      className={cn('flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[13px] [font-variant-numeric:tabular-nums]', className)}
    >
      <p className="text-muted-foreground" aria-live="polite">
        <span className="font-medium text-foreground">{first.toLocaleString()}–{last.toLocaleString()}</span>
        {' '}of {itemCount.toLocaleString()} {pluralize(itemCount, noun, nounPlural)}
      </p>
      <div className="flex items-center gap-0.5 rounded-md border border-border bg-card p-0.5">
        <Button
          variant="ghost"
          size="icon-xs"
          className="size-7 text-muted-foreground"
          aria-label="Previous page"
          disabled={page === 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="size-4" />
        </Button>
        {pageItems(page, pageCount).map(item =>
          typeof item === 'number' ? (
            <Button
              key={item}
              variant="ghost"
              size="xs"
              aria-label={`Page ${item}`}
              aria-current={item === page ? 'page' : undefined}
              onClick={() => onPageChange(item)}
              className="h-7 min-w-7 px-1.5 text-[13px] font-normal text-muted-foreground aria-[current=page]:bg-primary/15 aria-[current=page]:font-semibold aria-[current=page]:text-primary"
            >
              {item}
            </Button>
          ) : (
            <span key={item} aria-hidden className="w-7 select-none text-center text-muted-foreground/60">…</span>
          ),
        )}
        <Button
          variant="ghost"
          size="icon-xs"
          className="size-7 text-muted-foreground"
          aria-label="Next page"
          disabled={page === pageCount}
          onClick={() => onPageChange(page + 1)}
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </nav>
  )
}
