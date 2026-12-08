'use client'

import useSWR from 'swr'
import { apiFetch } from '@/lib/base-path'
import { TopBar } from '@/components/layout/top-bar'
import { Skeleton } from '@/components/ui/skeleton'
import { RetentionCard } from '@/components/settings/retention-card'
import { EffectiveSettingsCard } from '@/components/settings/effective-settings-card'
import { StorageCard } from '@/components/settings/storage-card'
import { AppSettingsCard } from '@/components/settings/app-settings-card'
import type { SettingsResponse } from '@/types/claude'

const fetcher = (url: string) =>
  apiFetch(url).then(r => { if (!r.ok) throw new Error(`API error ${r.status}`); return r.json() })

function SectionHeading({ title, description }: { title: string; description: string }) {
  return (
    <div>
      <h2 className="text-[13px] font-bold text-muted-foreground uppercase tracking-widest">{title}</h2>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
  )
}

export default function SettingsPage() {
  const { data, error } = useSWR<SettingsResponse>('/api/settings', fetcher)

  return (
    <div className="flex flex-col min-h-screen">
      <TopBar title="Settings" subtitle="Claude Code's settings and cc-tap's own" />
      <div className="p-4 md:p-6 space-y-6 t-stagger-group">
        <SectionHeading title="Claude Code" description="Read-only: cc-tap never changes these files." />
        {error && <p className="text-[#f87171] text-sm font-mono">Error: {String(error)}</p>}
        {data ? <RetentionCard retention={data.retention} /> : !error && <Skeleton className="h-56 rounded-xl" />}
        <EffectiveSettingsCard />
        {data ? <StorageCard storage={data.storage} claudeDir={data.app.claude_dir} /> : !error && <Skeleton className="h-48 rounded-xl" />}

        <SectionHeading title="cc-tap" description="This dashboard's own configuration." />
        {data ? <AppSettingsCard app={data.app} /> : !error && <Skeleton className="h-64 rounded-xl" />}
      </div>
    </div>
  )
}
