'use client'

import Link from 'next/link'
import { formatDuration, formatRelativeDate, formatSpend } from '@/lib/decode'
import type { ProjectSummary } from '@/types/claude'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { GitBranch, ArrowUpRight } from 'lucide-react'
import { FlagBadge } from '@/components/sessions/session-badges'
import { ProjectPath } from './project-path'

const LANG_COLORS: Record<string, string> = {
  TypeScript:  'bg-tap-series-2/10 text-tap-series-2 border-tap-series-2/25',
  JavaScript:  'bg-tap-warn/10 text-tap-warn border-tap-warn/25',
  Python:      'bg-tap-good/10 text-tap-good border-tap-good/25',
  Rust:        'bg-tap-series-1/10 text-tap-series-1 border-tap-series-1/25',
  Go:          'bg-tap-series-5/10 text-tap-series-5 border-tap-series-5/25',
  Java:        'bg-tap-bad/10 text-tap-bad border-tap-bad/25',
  'C++':       'bg-tap-series-4/10 text-tap-series-4 border-tap-series-4/25',
  C:           'bg-muted-foreground/10 text-muted-foreground border-muted-foreground/25',
  'C#':        'bg-tap-series-4/10 text-tap-series-4 border-tap-series-4/25',
  Ruby:        'bg-tap-bad/10 text-tap-bad border-tap-bad/25',
  PHP:         'bg-tap-series-2/10 text-tap-series-2 border-tap-series-2/25',
  Swift:       'bg-tap-series-1/10 text-tap-series-1 border-tap-series-1/25',
  Kotlin:      'bg-tap-series-4/10 text-tap-series-4 border-tap-series-4/25',
  CSS:         'bg-tap-series-2/10 text-tap-series-2 border-tap-series-2/25',
  HTML:        'bg-tap-bad/10 text-tap-bad border-tap-bad/25',
  Shell:       'bg-tap-good/10 text-tap-good border-tap-good/25',
  Bash:        'bg-tap-good/10 text-tap-good border-tap-good/25',
  Markdown:    'bg-muted-foreground/10 text-muted-foreground border-muted-foreground/25',
  JSON:        'bg-tap-warn/10 text-tap-warn border-tap-warn/25',
  YAML:        'bg-tap-series-3/10 text-tap-series-3 border-tap-series-3/25',
}

const FALLBACK_PALETTE = [
  'bg-tap-series-5/10 text-tap-series-5 border-tap-series-5/25',
  'bg-tap-series-4/10 text-tap-series-4 border-tap-series-4/25',
  'bg-tap-series-3/10 text-tap-series-3 border-tap-series-3/25',
  'bg-tap-series-2/10 text-tap-series-2 border-tap-series-2/25',
  'bg-tap-bad/10 text-tap-bad border-tap-bad/25',
  'bg-tap-warn/10 text-tap-warn border-tap-warn/25',
]

function langColor(lang: string): string {
  if (LANG_COLORS[lang]) return LANG_COLORS[lang]
  let hash = 0
  for (let i = 0; i < lang.length; i++) hash = (hash * 31 + lang.charCodeAt(i)) >>> 0
  return FALLBACK_PALETTE[hash % FALLBACK_PALETTE.length]
}

export function ProjectCard({ project }: { project: ProjectSummary }) {
  const topTools = Object.entries(project.tool_counts ?? {})
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5)

  const topLangs = Object.entries(project.languages ?? {})
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3)

  const linesAdded = project.total_lines_added ?? 0
  const linesRemoved = project.total_lines_removed ?? 0

  return (
    <Link href={`/projects/${project.slug}`} className="group block">
      <Card className="h-full gap-0 overflow-hidden py-0 transition-[border-color,box-shadow] duration-200 ease-out hover:border-primary/40 hover:shadow-md">
        <CardHeader className="gap-2.5 px-4 pt-4 pb-3">
          <div className="flex min-w-0 items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <h2 className="flex items-center gap-1 truncate text-[15px] font-semibold leading-snug text-foreground transition-colors group-hover:text-primary">
                {project.display_name}
                <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
              </h2>
              <ProjectPath path={project.project_path} className="mt-0.5 text-[11px]" />
            </div>
            <span className="shrink-0 whitespace-nowrap text-[11px] text-muted-foreground">
              {formatRelativeDate(project.last_active)}
            </span>
          </div>

          <div className="flex min-h-5 flex-wrap items-center gap-1.5">
            {topLangs.map(([lang]) => (
              <Badge key={lang} variant="outline" className={`h-5 px-1.5 py-0 text-[11px] font-medium ${langColor(lang)}`}>
                {lang}
              </Badge>
            ))}
            {project.uses_mcp && <FlagBadge flag="mcp" />}
            {project.uses_task_agent && <FlagBadge flag="agents" />}
            {project.branches.length > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <GitBranch className="size-3 shrink-0" aria-hidden />
                <span className="max-w-28 truncate font-mono">{project.branches[0]}</span>
                {project.branches.length > 1 && (
                  <span title={project.branches.join(', ')}>
                    and {project.branches.length - 1} more {project.branches.length === 2 ? 'branch' : 'branches'}
                  </span>
                )}
              </span>
            )}
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-3 px-4 pb-4">
          <div className="grid grid-cols-3 divide-x divide-border rounded-md border border-border bg-muted/30">
            <Metric label="Sessions" value={project.session_count.toLocaleString()} />
            <Metric label="Active" value={formatDuration(project.total_active_minutes)} />
            <Metric label="Cost" value={formatSpend(project.estimated_cost)} />
          </div>

          {topTools.length > 0 && (
            <div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span className="truncate" title={topTools.map(([t, c]) => `${t}: ${c.toLocaleString()}`).join(', ')}>
                  Most used: {topTools.map(([t]) => t).join(' · ')}
                </span>
                {linesAdded + linesRemoved > 0 && (
                  <span className="shrink-0 font-mono [font-variant-numeric:tabular-nums]">
                    <span className="text-tap-good">+{linesAdded.toLocaleString()}</span>{' '}
                    <span className="text-tap-bad">−{linesRemoved.toLocaleString()}</span>
                  </span>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </Link>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 px-3 py-2">
      <span className="text-[11px] text-muted-foreground">{label}</span>
      <span className="truncate text-sm font-semibold [font-variant-numeric:tabular-nums] text-foreground">
        {value}
      </span>
    </div>
  )
}
