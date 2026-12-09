'use client'

import { useSyncExternalStore } from 'react'
import Link from 'next/link'
import { AlertTriangle } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { formatBytes, formatCost, pluralize } from '@/lib/decode'
import { parsePageOverrides } from '@/lib/nav-pages'
import { readSidebarPages, subscribeSidebarPages, writeSidebarPages } from '@/lib/sidebar-storage'
import type { AppSettings } from '@/types/claude'

const PLAN_LABELS: Record<string, string> = { pro: 'Pro', max5x: 'Max 5×', max20x: 'Max 20×', custom: 'Custom' }
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1'])

function Row({ label, children, hint }: { label: string; children: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-[10rem_1fr] gap-x-4 gap-y-0.5 py-2 border-t border-border first:border-t-0">
      <dt className="text-xs text-muted-foreground pt-0.5">{label}</dt>
      <dd className="text-sm min-w-0">
        {children}
        {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
      </dd>
    </div>
  )
}

function Group({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <Card className="gap-2">
      <CardHeader>
        <CardTitle className="text-sm">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        <dl>{children}</dl>
      </CardContent>
    </Card>
  )
}

function Mono({ children }: { children: React.ReactNode }) {
  return <span className="font-mono text-xs break-all">{children}</span>
}

function ModelList({ models, empty }: { models: string[]; empty: string }) {
  if (models.length === 0) return <span className="text-muted-foreground">{empty}</span>
  return <Mono>{models.join(', ')}</Mono>
}

function SidebarPinsRow() {
  const raw = useSyncExternalStore(subscribeSidebarPages, readSidebarPages, () => null)
  const moved = Object.keys(parsePageOverrides(raw)).length
  return (
    <Row label="Sidebar pages" hint="Pin or unpin a page from the sidebar by hovering it.">
      <div className="flex items-center gap-3">
        <span>{moved === 0 ? 'Default layout' : `${moved} ${pluralize(moved, 'page')} moved`}</span>
        {moved > 0 && (
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => writeSidebarPages({})}>
            Reset
          </Button>
        )}
      </div>
    </Row>
  )
}

const CLAUDE_DIR_SOURCE: Record<AppSettings['claude_dir_source'], string> = {
  default: 'The default location',
  env: 'From CLAUDE_CONFIG_DIR',
  demo: 'Generated demo data (--demo)',
}

export function AppSettingsCard({ app }: { app: AppSettings }) {
  const exposed = app.bind_host !== undefined && !LOOPBACK_HOSTS.has(app.bind_host)
  const captureShare = app.capture.retention_bytes > 0 ? (app.capture.stored_bytes / app.capture.retention_bytes) * 100 : 0

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Group title="Data" description="Where cc-tap reads from and keeps its own files.">
        <Row label="Claude Code folder" hint={CLAUDE_DIR_SOURCE[app.claude_dir_source]}>
          <Mono>{app.claude_dir}</Mono>
        </Row>
        <Row label="cc-tap folder" hint={app.state_dir_from_env ? 'From CC_LENS_CONFIG_DIR' : 'Set CC_LENS_CONFIG_DIR to move it'}>
          <Mono>{app.state_dir}</Mono>
        </Row>
        {app.version && <Row label="Version"><Mono>v{app.version}</Mono></Row>}
      </Group>

      <Group title="Server" description="Who can reach this dashboard.">
        <Row
          label="Listening on"
          hint={app.bind_host === undefined
            ? 'Run from source: Next.js binds 0.0.0.0 unless you pass -H 127.0.0.1.'
            : exposed ? 'Other machines on your network can open this dashboard.' : 'Only this machine can open it.'}
        >
          <span className={exposed ? 'flex items-center gap-1.5 text-amber-600 dark:text-amber-400' : ''}>
            {exposed && <AlertTriangle className="w-3.5 h-3.5" />}
            <Mono>{app.bind_host ?? 'Next.js default'}</Mono>
          </span>
        </Row>
        <Row label="Extra host names" hint="CC_LENS_ALLOWED_HOSTS. localhost, IP addresses and this machine's name always work.">
          {app.allowed_hosts.length === 0 ? <span className="text-muted-foreground">None</span> : <Mono>{app.allowed_hosts.join(', ')}</Mono>}
        </Row>
        <SidebarPinsRow />
      </Group>

      <Group title="Costs" description="pricing.json and context.json load once: restart cc-tap after editing them.">
        <Row label="Monthly budget">
          {app.monthly_budget_usd ? formatCost(app.monthly_budget_usd) : <span className="text-muted-foreground">Not set</span>}
          {' · '}<Link href="/insights" className="text-primary hover:underline">Edit on Insights</Link>
        </Row>
        <Row label="Plan">
          {app.usage_plan ? PLAN_LABELS[app.usage_plan] ?? app.usage_plan : <span className="text-muted-foreground">Detected from your account</span>}
          {' · '}<Link href="/usage" className="text-primary hover:underline">Edit on Usage</Link>
        </Row>
        <Row label="Price overrides" hint={<>In <Mono>{app.state_dir}/pricing.json</Mono></>}>
          <ModelList models={app.pricing_overrides} empty="None" />
        </Row>
        <Row label="Context overrides" hint={<>In <Mono>{app.state_dir}/context.json</Mono></>}>
          <ModelList models={app.context_overrides} empty="None" />
        </Row>
        {app.fallback_priced.length > 0 && (
          <Row label="Borrowed prices" hint="These models have no price of their own. Add them to pricing.json to price them exactly.">
            <ul className="space-y-0.5">
              {app.fallback_priced.map(f => (
                <li key={f.model} className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <Mono>{f.model}</Mono>
                  <span className="text-xs text-muted-foreground">priced as <Mono>{f.priced_as}</Mono></span>
                </li>
              ))}
            </ul>
          </Row>
        )}
      </Group>

      <Group title="Live Capture and Team">
        <Row label="Capture proxy">
          {app.capture.running
            ? <>Running on port <Mono>{app.capture.port}</Mono></>
            : <span className="text-muted-foreground">Stopped</span>}
          {' · '}<Link href="/live" className="text-primary hover:underline">Open Live</Link>
        </Row>
        <Row label="Forwards to"><Mono>{app.capture.upstream}</Mono></Row>
        <Row
          label="Captures kept"
          hint={`Up to ${app.capture.retention_days} days and ${formatBytes(app.capture.retention_bytes)} (CC_LENS_RETENTION_DAYS, CC_LENS_RETENTION_BYTES).`}
        >
          <div className="flex items-center gap-3">
            <Progress value={Math.min(100, captureShare)} className="h-1.5 max-w-40" />
            <span className="text-xs tabular-nums">{formatBytes(app.capture.stored_bytes)}</span>
          </div>
        </Row>
        <Row label="Team folder" hint={`${app.team.files} ${pluralize(app.team.files, 'export')} · ${app.team.token_set ? 'accepts cc-tap push with CC_LENS_TEAM_TOKEN' : 'cc-tap push needs CC_LENS_TEAM_TOKEN on this hub'}`}>
          <Mono>{app.team.dir}</Mono>
        </Row>
      </Group>
    </div>
  )
}
