'use client'

import { useState } from 'react'
import useSWR from 'swr'
import Link from 'next/link'
import { SlidersHorizontal, ArrowUpRight } from 'lucide-react'
import { apiFetch } from '@/lib/base-path'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { summarizeSettings, type SettingFact } from '@/lib/effective-settings'
import { pluralize } from '@/lib/decode'
import { cn } from '@/lib/utils'
import { JsonValue, inlineJson } from './json-value'
import { ScopeBadge } from './scope-badge'
import type { EffectiveSetting, EffectiveSettingsResponse, ProjectSummary, SettingsLayer } from '@/types/claude'

const fetcher = (url: string) =>
  apiFetch(url).then(r => { if (!r.ok) throw new Error(`API error ${r.status}`); return r.json() })

const USER_ONLY = '__user__'

function FactTile({ fact }: { fact: SettingFact }) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{fact.label}</p>
        <div className="flex items-center gap-1">
          {fact.scopes.map(s => <ScopeBadge key={s} scope={s} />)}
          {fact.href && <ArrowUpRight className="w-3 h-3 text-muted-foreground" />}
        </div>
      </div>
      <p className="font-mono text-sm font-bold mt-1 truncate" title={fact.value}>{fact.value}</p>
      {fact.detail && <p className="text-xs text-muted-foreground mt-1 line-clamp-2" title={fact.detail}>{fact.detail}</p>}
    </>
  )
  const className = 'block rounded-md border border-border p-3'
  if (!fact.href) return <div className={className}>{body}</div>
  return (
    <Link href={fact.href} className={`${className} transition-colors hover:border-primary/50 hover:bg-muted/50`}>
      {body}
    </Link>
  )
}

function LayerRow({ layer }: { layer: SettingsLayer }) {
  const keys = Object.keys(layer.settings).length
  const status = !layer.exists
    ? 'not present'
    : layer.error ?? `${keys} ${pluralize(keys, 'key')}`
  return (
    <div className="flex items-center gap-3 text-xs">
      <ScopeBadge scope={layer.scope} className="w-16 justify-center" />
      <span className={`font-mono truncate ${layer.exists ? '' : 'text-muted-foreground/60'}`} title={layer.path}>{layer.path}</span>
      <span className={`ml-auto shrink-0 ${layer.error ? 'text-tap-bad' : 'text-muted-foreground'}`}>{status}</span>
    </div>
  )
}

function SettingRow({ setting }: { setting: EffectiveSetting }) {
  const value = inlineJson(setting.value)
  return (
    <tr className="border-t border-border align-top">
      <td className="py-1.5 pr-4 font-mono text-xs whitespace-nowrap">{setting.path.join('.')}</td>
      <td className="py-1.5 pr-4 font-mono text-xs break-all max-w-md">
        <span className="line-clamp-3" title={value}>{value}</span>
      </td>
      <td className="py-1.5 pr-4 whitespace-nowrap">
        <div className="flex gap-1">{setting.scopes.map(s => <ScopeBadge key={s} scope={s} />)}</div>
      </td>
      <td className="py-1.5 text-xs text-muted-foreground">
        {setting.overridden.map(o => (
          <div key={o.scope} className="truncate max-w-56" title={inlineJson(o.value)}>
            overrides {o.scope}: <span className="font-mono line-through">{inlineJson(o.value)}</span>
          </div>
        ))}
        {setting.scopes.length > 1 && 'lists combined'}
      </td>
    </tr>
  )
}

export function EffectiveSettingsCard() {
  const [project, setProject] = useState(USER_ONLY)
  const { data: projects } = useSWR<{ projects: ProjectSummary[] }>('/api/projects', fetcher, { revalidateOnFocus: false })
  const query = project === USER_ONLY ? '' : `?project=${encodeURIComponent(project)}`
  const { data, error } = useSWR<EffectiveSettingsResponse>(`/api/settings/effective${query}`, fetcher, { keepPreviousData: true })

  const shown = error ? undefined : data
  const stale = shown !== undefined && (shown.project?.slug ?? USER_ONLY) !== project
  const facts = shown ? summarizeSettings(shown.effective) : []
  const conflicts = shown?.effective.filter(e => e.overridden.length > 0).length ?? 0

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2"><SlidersHorizontal className="w-4 h-4" /> Settings in effect</CardTitle>
            <CardDescription>
              What Claude Code applies when it starts in a project. Higher scopes win: managed, local, project, then user.
              Lists such as permission rules combine.
            </CardDescription>
          </div>
          <Select value={project} onValueChange={setProject}>
            <SelectTrigger className="w-full sm:w-64 shrink-0" aria-label="Project">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={USER_ONLY}>No project (user settings)</SelectItem>
              {projects?.projects.map(p => (
                <SelectItem key={p.slug} value={p.slug}>{p.display_name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent className={cn('space-y-5', stale && 'opacity-50')} aria-busy={stale}>
        {error && <p className="text-sm text-tap-bad">Could not read settings: {String(error)}</p>}
        {!shown && !error && <Skeleton className="h-48 rounded-md" />}
        {shown && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {facts.map(f => <FactTile key={f.id} fact={f} />)}
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">Files read, highest precedence first</p>
              {shown.layers.map(l => <LayerRow key={l.path} layer={l} />)}
              <p className="text-xs text-muted-foreground/70 pt-1">
                Not visible here: --settings flags, MDM profiles, registry policies and server-managed settings.
              </p>
            </div>

            <details className="group">
              <summary className="text-sm font-medium underline-offset-4 select-none hover:underline">
                Every setting ({shown.effective.length}){conflicts > 0 && `, ${conflicts} overridden`}
              </summary>
              <div className="overflow-x-auto mt-3">
                <table className="w-full text-left">
                  <thead>
                    <tr className="text-xs text-muted-foreground">
                      <th className="pb-1.5 pr-4 font-medium">Key</th>
                      <th className="pb-1.5 pr-4 font-medium">Value</th>
                      <th className="pb-1.5 pr-4 font-medium">From</th>
                      <th className="pb-1.5 font-medium">Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.effective.map(s => <SettingRow key={s.path.join('\u0000')} setting={s} />)}
                  </tbody>
                </table>
              </div>
            </details>

            <details>
              <summary className="text-sm font-medium underline-offset-4 select-none hover:underline">Raw files</summary>
              <div className="space-y-3 mt-3">
                {shown.layers.filter(l => l.exists).map(l => (
                  <div key={l.path} className="rounded-md border border-border p-3">
                    <div className="flex items-center gap-2 mb-2">
                      <ScopeBadge scope={l.scope} />
                      <span className="font-mono text-xs text-muted-foreground truncate">{l.path}</span>
                    </div>
                    <div className="font-mono text-xs leading-relaxed overflow-x-auto">
                      <JsonValue value={l.settings} />
                    </div>
                  </div>
                ))}
              </div>
            </details>
          </>
        )}
      </CardContent>
    </Card>
  )
}
