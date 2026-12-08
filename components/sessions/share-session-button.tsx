'use client'

import { useState } from 'react'
import { Check, Copy, Download, Loader2, Share2 } from 'lucide-react'
import { apiFetch } from '@/lib/base-path'
import { formatBytes } from '@/lib/decode'
import type { RedactionCounts } from '@/lib/bundle-redact'
import { Button } from '@/components/ui/button'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog'

interface Exported {
  name: string
  bytes: number
  files: number
  redaction: RedactionCounts | null
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`

function maskedSummary(r: RedactionCounts): string {
  const parts = [
    r.secrets > 0 && plural(r.secrets, 'secret'),
    r.emails > 0 && plural(r.emails, 'e-mail address', 'e-mail addresses'),
    r.home_paths > 0 && plural(r.home_paths, 'home path'),
    r.attachments > 0 && plural(r.attachments, 'attachment'),
  ].filter(Boolean)
  return parts.length > 0 ? `Masked ${parts.join(', ')}.` : 'Nothing matched the redaction patterns.'
}

/** Export the session as a redacted bundle a colleague opens with `cc-tap --open` */
export function ShareSessionButton({ sessionId }: { sessionId: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [exported, setExported] = useState<Exported | null>(null)
  const [copied, setCopied] = useState(false)

  const command = `npx cc-tap --open ${exported?.name ?? '<file>.cctap'}`

  async function download() {
    setBusy(true)
    setError(null)
    try {
      const res = await apiFetch(`/api/sessions/${encodeURIComponent(sessionId)}/bundle`)
      if (!res.ok) {
        const err = await res.json().catch(() => null)
        throw new Error(err?.error ?? `Export failed (${res.status})`)
      }
      const blob = await res.blob()
      const name = res.headers.get('X-CC-Tap-Bundle-Name') ?? `session-${sessionId.slice(0, 8)}.cctap`
      let redaction: RedactionCounts | null = null
      try { redaction = JSON.parse(res.headers.get('X-CC-Tap-Redaction') ?? 'null') } catch { /* shown without counts */ }

      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = name
      a.click()
      URL.revokeObjectURL(url)
      setExported({ name, bytes: blob.size, files: Number(res.headers.get('X-CC-Tap-Bundle-Files')) || 1, redaction })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed')
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(command)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch { /* clipboard refused: the command is on screen */ }
  }

  return (
    <Dialog onOpenChange={open => { if (!open) { setError(null); setExported(null) } }}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5">
          <Share2 className="h-3.5 w-3.5" /> Share
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share this session</DialogTitle>
          <DialogDescription>
            Download the session as one redacted file. A colleague opens it in their own cc-tap, with the
            replay, the agents and the costs, and nothing is uploaded.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div>
            <p className="font-medium">In the file</p>
            <p className="text-muted-foreground">
              The transcript of this session, of its sub-agents and of its workflow runs. Raw API captures are left out.
            </p>
          </div>
          <div>
            <p className="font-medium">Masked</p>
            <p className="text-muted-foreground">
              API keys, tokens and passwords that match a known pattern, e-mail addresses, your home directory
              and user name. Images and other attachments are removed.
            </p>
          </div>
          <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
            Prompts, code, file contents and command output stay readable, and a secret with no recognisable
            shape is not caught. Send the file only to someone who may see this project.
          </p>

          {exported && (
            <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs">
              <p className="font-medium text-foreground">
                {exported.name} · {formatBytes(exported.bytes)} · {plural(exported.files, 'file')}
              </p>
              {exported.redaction && <p className="mt-0.5 text-muted-foreground">{maskedSummary(exported.redaction)}</p>}
            </div>
          )}
          {error && <p className="text-xs text-destructive">{error}</p>}

          <div>
            <p className="mb-1 text-xs text-muted-foreground">Your colleague runs this next to the file:</p>
            <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 py-1 pl-3 pr-1">
              <code className="flex-1 overflow-x-auto whitespace-nowrap font-mono text-xs">{command}</code>
              <Button variant="ghost" size="icon-xs" onClick={copy} aria-label="Copy the command">
                {copied ? <Check /> : <Copy />}
              </Button>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button onClick={download} disabled={busy} className="gap-2">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {exported ? 'Download again' : 'Download bundle'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
