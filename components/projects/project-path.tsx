import { homeRelativePath, parentDirectory } from '@/lib/display-path'
import { cn } from '@/lib/utils'

export function ProjectPath({ path, className }: { path: string; className?: string }) {
  if (!path) return null
  const shown = parentDirectory(homeRelativePath(path))
  return (
    <p dir="rtl" title={homeRelativePath(path)} className={cn('truncate text-left font-mono text-muted-foreground', className)}>
      <bdi dir="ltr">{shown}</bdi>
    </p>
  )
}
