import { HardDrive } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { formatBytes, projectDisplayName } from '@/lib/decode'
import type { ClaudeStorage } from '@/types/claude'

const SHOWN_ENTRIES = 8

function SizeRow({ label, title, bytes, total }: { label: string; title?: string; bytes: number; total: number }) {
  return (
    <div className="grid grid-cols-[minmax(0,10rem)_1fr_4.5rem] items-center gap-3 text-xs">
      <span className="font-mono truncate" title={title ?? label}>{label}</span>
      <Progress value={total > 0 ? (bytes / total) * 100 : 0} className="h-1.5" />
      <span className="text-right tabular-nums text-muted-foreground">{formatBytes(bytes)}</span>
    </div>
  )
}

export function StorageCard({ storage, claudeDir }: { storage: ClaudeStorage; claudeDir: string }) {
  const shown = storage.entries.slice(0, SHOWN_ENTRIES)
  const rest = storage.entries.slice(SHOWN_ENTRIES).reduce((sum, e) => sum + e.bytes, 0)
  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div>
            <CardTitle>Storage <span className="text-primary font-mono">{formatBytes(storage.total_bytes)}</span></CardTitle>
            <CardDescription className="font-mono truncate">{claudeDir}</CardDescription>
          </div>
          <HardDrive className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
        </div>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">By folder</p>
          {shown.map(e => <SizeRow key={e.name} label={e.name} bytes={e.bytes} total={storage.total_bytes} />)}
          {rest > 0 && <SizeRow label="everything else" bytes={rest} total={storage.total_bytes} />}
        </div>
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">Largest projects</p>
          {storage.projects.length === 0 && <p className="text-xs text-muted-foreground">No projects yet.</p>}
          {storage.projects.map(p => (
            <SizeRow key={p.slug} label={projectDisplayName(p.path)} title={p.path} bytes={p.bytes} total={storage.total_bytes} />
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
