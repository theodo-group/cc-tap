'use client'

import { useEffect, useRef, useState } from 'react'
import type { Finding, FindingLink } from '@/lib/session-diagnosis'
import { Button } from '@/components/ui/button'
import { ArrowUp, Bot, ChevronDown, ChevronRight, MessageSquare, Stethoscope, Workflow as WorkflowIcon } from 'lucide-react'

const SEVERITY: Record<Finding['severity'], { dot: string; label: string }> = {
  high:   { dot: 'bg-tap-bad',   label: 'High impact' },
  medium: { dot: 'bg-tap-warn',  label: 'Medium impact' },
  info:   { dot: 'bg-tap-series-2', label: 'For information' },
}

interface Props {
  findings: Finding[]
  complete: boolean
  onOpen(link: FindingLink): void
}

function linkKey(link: FindingLink): string {
  return `${link.turn_uuid ?? link.agent_id ?? link.workflow_id}:${link.label}`
}

function LinkTarget({ link }: { link: FindingLink }) {
  if (link.turn_uuid) return <MessageSquare aria-hidden />
  if (link.workflow_id) return <WorkflowIcon aria-hidden />
  return <Bot aria-hidden />
}

function linkTitle(link: FindingLink): string {
  if (link.turn_uuid) return `Open ${link.label.split(' · ')[0]} in the Replay`
  if (link.workflow_id) return `Open the workflow run ${link.label.replace(/^Workflow /, '')}`
  return `Open the agent run ${link.label}`
}

export function DiagnosisPanel({ findings, complete, onOpen }: Props) {
  const [open, setOpen] = useState(true)
  const sectionRef = useRef<HTMLElement>(null)
  const [cameFrom, setCameFrom] = useState<string | null>(null)
  const [inView, setInView] = useState(true)
  const hasFindings = findings.length > 0

  useEffect(() => {
    const section = sectionRef.current
    if (!section) return
    let wasAway = false
    const observer = new IntersectionObserver(([entry]) => {
      setInView(entry.isIntersecting)
      if (entry.isIntersecting && wasAway) setCameFrom(null)
      wasAway = !entry.isIntersecting
    })
    observer.observe(section)
    return () => observer.disconnect()
  }, [hasFindings])

  const openLink = (link: FindingLink) => {
    if (link.turn_uuid) setCameFrom(linkKey(link))
    onOpen(link)
  }

  const goBack = () => {
    const section = sectionRef.current
    if (!section) return
    section.scrollIntoView({ block: 'start' })
    section.querySelector<HTMLButtonElement>(`[data-link-key="${CSS.escape(cameFrom ?? '')}"]`)?.focus({ preventScroll: true })
    setCameFrom(null)
  }

  if (!hasFindings) {
    return (
      <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
        <Stethoscope className="h-3.5 w-3.5" />
        {complete ? 'Diagnosis: nothing stands out in this session.' : 'Diagnosis: checking the agents…'}
      </p>
    )
  }

  return (
    <section ref={sectionRef} className="mt-4 scroll-mt-4 rounded-xl border border-border bg-card" aria-label="Session diagnosis">
      <button
        type="button"
        className={`group flex w-full cursor-pointer items-center gap-2 px-4 py-2.5 text-left text-sm font-medium outline-none transition-colors hover:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 ${open ? 'rounded-t-xl' : 'rounded-xl'}`}
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
      >
        {open
          ? <ChevronDown className="h-4 w-4 text-muted-foreground group-hover:text-foreground" aria-hidden />
          : <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-foreground" aria-hidden />}
        <Stethoscope className="h-4 w-4" aria-hidden />
        Diagnosis
        <span className="rounded-full bg-muted px-1.5 text-[10px] tabular-nums text-muted-foreground">{findings.length}</span>
        <span className="ml-auto text-xs font-normal text-muted-foreground group-hover:text-foreground">
          {open ? 'Hide' : `Show ${findings.length === 1 ? 'finding' : 'findings'}`}
        </span>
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
                      key={linkKey(link)}
                      data-link-key={linkKey(link)}
                      variant="outline"
                      size="xs"
                      className="cursor-pointer text-[11px] tabular-nums hover:border-primary/40 hover:bg-muted hover:text-foreground dark:hover:border-primary/40 dark:hover:bg-input/60 [&:hover_svg]:text-primary"
                      title={linkTitle(link)}
                      onClick={() => openLink(link)}
                    >
                      <LinkTarget link={link} />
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
      {cameFrom && !inView && (
        <Button
          variant="outline"
          size="sm"
          onClick={goBack}
          className="fixed top-4 left-1/2 z-40 -translate-x-1/2 rounded-full bg-background/95 shadow-lg backdrop-blur"
        >
          <ArrowUp aria-hidden />
          Back to Diagnosis
        </Button>
      )}
    </section>
  )
}
