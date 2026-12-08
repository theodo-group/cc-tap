import { cn } from '@/lib/utils'

export function ShimmerText({ text, className }: { text: string; className?: string }) {
  return (
    <span className={cn('t-shimmer', className)} data-text={text}>
      {text}
    </span>
  )
}
