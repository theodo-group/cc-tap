'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowDown } from 'lucide-react'
import { formatDuration, formatRelativeDate, formatSpend } from '@/lib/decode'
import { opensRow } from '@/lib/row-click'
import { cn } from '@/lib/utils'
import type { ProjectSummary } from '@/types/claude'
import { ProjectPath } from './project-path'

export type ProjectSortKey = 'last_active' | 'estimated_cost' | 'session_count' | 'total_active_minutes'

const COLUMNS: Array<{ key: ProjectSortKey; label: string; value: (p: ProjectSummary) => string }> = [
  { key: 'last_active', label: 'Last active', value: p => formatRelativeDate(p.last_active) },
  { key: 'session_count', label: 'Sessions', value: p => p.session_count.toLocaleString() },
  { key: 'total_active_minutes', label: 'Active', value: p => formatDuration(p.total_active_minutes) },
  { key: 'estimated_cost', label: 'Cost', value: p => formatSpend(p.estimated_cost) },
]

export function ProjectTable({ projects, sort, onSort }: {
  projects: ProjectSummary[]
  sort: ProjectSortKey
  onSort: (key: ProjectSortKey) => void
}) {
  const router = useRouter()
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-b border-border bg-muted">
            <th scope="col" className="w-full px-3 py-2 text-left text-[12px] font-semibold text-muted-foreground">Project</th>
            {COLUMNS.map(c => (
              <th key={c.key} scope="col" aria-sort={sort === c.key ? 'descending' : 'none'} className="px-3 py-2 text-right">
                <button
                  type="button"
                  onClick={() => onSort(c.key)}
                  className={cn(
                    'inline-flex items-center gap-1 whitespace-nowrap text-[12px] font-semibold transition-colors hover:text-foreground',
                    sort === c.key ? 'text-foreground' : 'text-muted-foreground',
                  )}
                >
                  {c.label}
                  <ArrowDown className={cn('size-3', sort !== c.key && 'opacity-0')} aria-hidden />
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {projects.map(p => (
            <tr
              key={p.slug}
              onClick={e => {
                if (opensRow(e)) router.push(`/projects/${p.slug}`)
              }}
              className="cursor-pointer border-b border-border/50 transition-colors last:border-0 hover:bg-muted/50 has-[a:focus-visible]:bg-muted/50"
            >
              <td className="max-w-0 px-3 py-2">
                <Link href={`/projects/${p.slug}`} className="block truncate font-medium text-foreground">
                  {p.display_name}
                </Link>
                <ProjectPath path={p.project_path} className="text-[11px]" />
              </td>
              {COLUMNS.map(c => (
                <td key={c.key} className={cn('whitespace-nowrap px-3 py-2 text-right [font-variant-numeric:tabular-nums]', c.key === 'last_active' ? 'text-muted-foreground' : 'text-foreground')}>
                  {c.value(p)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
