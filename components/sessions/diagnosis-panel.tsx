'use client'

import { useState } from 'react'
import type { Finding, FindingLink } from '@/lib/session-diagnosis'
import { Button } from '@/components/ui/button'
import { ChevronDown, ChevronRight, Stethoscope } from 'lucide-react'

const SEVERITY: Record<Finding['severity'], { dot: string; label: string }> = {
  high:   { dot: 'bg-red-500',   label: 'High impact' },
  medium: { dot: 'bg-amber-500', label: 'Medium impact' },
  info:   { dot: 'bg-blue-500',  label: 'For information' },
}

interface Props {
  findings: Finding[]
  /** False until the agents have loaded, so an empty list is not yet a clean bill */
  complete: boolean
  onOpen(link: FindingLink): void
}

export function DiagnosisPanel({ findings, complete, onOpen }: Props) {
  const [open, setOpen] = useState(true)

  if (findings.length === 0) {
    return (
      <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
        <Stethoscope className="h-3.5 w-3.5" />
        {complete ? 'Diagnosis: nothing stands out in this session.' : 'Diagnosis: checking the agents…'}
      </p>
    )
  }

  return (
    <section className="mt-4 rounded-xl border border-border bg-card" aria-label="Session diagnosis">
      <button
        type="button"
        className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-medium"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
      >
        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        <Stethoscope className="h-4 w-4" />
        Diagnosis
        <span className="rounded-full bg-muted px-1.5 text-[10px] tabular-nums text-muted-foreground">{findings.length}</span>
      </button>
      {open && (
        <ul className="divide-y divide-border border-t border-border">
          {findings.map(f => (
            <li key={f.id} className="flex gap-3 px-4 py-3">
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${SEVERITY[f.severity].dot}`} title={SEVERITY[f.severity].label} aria-label={SEVERITY[f.severity].label} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{f.title}</p>
                <p className="mt-0.5 break-words text-xs text-muted-foreground">{f.detail}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {f.links.map(link => (
                    <Button
                      key={`${link.turn_uuid ?? link.agent_id ?? link.workflow_id}:${link.label}`}
                      variant="outline"
                      size="sm"
                      className="h-6 px-2 text-[11px] tabular-nums"
                      onClick={() => onOpen(link)}
                    >
                      {link.label}
                    </Button>
                  ))}
                  {!!f.more && (
                    <span className="self-center text-[11px] tabular-nums text-muted-foreground">+{f.more} more</span>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
