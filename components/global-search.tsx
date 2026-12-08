'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useCommandState } from 'cmdk'
import { FileText, FolderOpen, MessageSquare, Brain } from 'lucide-react'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandKbd,
  CommandList,
  CommandMeta,
} from '@/components/ui/command'
import { NAV } from '@/components/layout/nav'
import { G_MAP } from '@/components/use-global-keyboard-nav'
import { apiFetch } from '@/lib/base-path'
import { projectDisplayName, pluralize, formatRelativeDate } from '@/lib/decode'
import type { PlanFile, MemoryEntry } from '@/lib/claude-reader'
import type { SessionWithFacet, ProjectSummary } from '@/types/claude'

const ICON = 'size-3.5 shrink-0 text-muted-foreground group-data-[selected=true]:text-background'

const G_KEY = Object.fromEntries(Object.entries(G_MAP).map(([key, href]) => [href, key]))

const pathOf = (value: string) => value.split('#')[0]

function matchKeywords(_value: string, search: string, keywords: string[] = []) {
  const haystack = keywords.join(' ').toLowerCase()
  const terms = search.toLowerCase().split(/\s+/).filter(Boolean)
  if (!terms.every(term => haystack.includes(term))) return 0
  const title = (keywords[0] ?? '').toLowerCase()
  if (title.startsWith(terms[0])) return 1
  return title.includes(terms[0]) ? 0.7 : 0.4
}

function NoMatch({ pending }: { pending: boolean }) {
  const search = useCommandState(state => state.search)
  return <>{pending ? 'still indexing, nothing yet for' : 'no match for'} <span className="text-foreground">{search}</span></>
}

function Destination() {
  const value = useCommandState(state => state.value)
  if (!value) return null
  return (
    <span className="min-w-0 truncate">
      <span className="text-primary">→</span> {pathOf(value)}
    </span>
  )
}

export function GlobalSearch() {
  const [open, setOpen] = useState(false)
  const [sessions, setSessions] = useState<SessionWithFacet[]>([])
  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const [plans, setPlans] = useState<PlanFile[]>([])
  const [memories, setMemories] = useState<MemoryEntry[]>([])
  const [pending, setPending] = useState(0)
  const requested = useRef(false)
  const router = useRouter()

  useEffect(() => {
    if (!open || requested.current) return
    requested.current = true
    const load = (path: string, apply: (data: Record<string, never[]>) => void) => {
      setPending(n => n + 1)
      apiFetch(path).then(r => r.json()).then(apply).catch(() => {}).finally(() => setPending(n => n - 1))
    }
    load('/api/sessions', d => setSessions(d.sessions ?? []))
    load('/api/projects', d => setProjects(d.projects ?? []))
    load('/api/plans', d => setPlans(d.plans ?? []))
    load('/api/memory', d => setMemories(d.memories ?? []))
  }, [open])

  useEffect(() => {
    const handler = () => setOpen(true)
    window.addEventListener('open-search', handler)
    return () => window.removeEventListener('open-search', handler)
  }, [])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setOpen(o => !o)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  function navigate(value: string) {
    router.push(pathOf(value))
    setOpen(false)
  }

  return (
    <CommandDialog open={open} onOpenChange={setOpen} filter={matchKeywords}>
      <CommandInput placeholder="jump to a page, session, project…" />
      <CommandList>
        <CommandEmpty><NoMatch pending={pending > 0} /></CommandEmpty>

        <CommandGroup heading="Pages" hint="g then a key jumps there from any page">
          {NAV.map(({ href, label, icon: Icon }) => (
            <CommandItem key={href} value={href} keywords={[label]} onSelect={navigate}>
              <Icon className={ICON} />
              {label}
              <CommandMeta className="flex gap-1">
                {G_KEY[href] && <><CommandKbd>g</CommandKbd><CommandKbd>{G_KEY[href]}</CommandKbd></>}
              </CommandMeta>
            </CommandItem>
          ))}
        </CommandGroup>

        {sessions.length > 0 && (
          <CommandGroup heading="Sessions">
            {sessions.slice(0, 80).map(s => {
              const project = projectDisplayName(s.project_path ?? '')
              const title = s.ai_title || s.first_prompt || s.slug || s.session_id.slice(0, 12)
              return (
                <CommandItem
                  key={s.session_id}
                  value={`/sessions/${s.session_id}`}
                  keywords={[s.ai_title ?? '', s.slug ?? '', s.first_prompt ?? '', project]}
                  onSelect={navigate}
                >
                  <MessageSquare className={ICON} />
                  <span className="min-w-0 flex-1 truncate">{title}</span>
                  <CommandMeta>{project} · {formatRelativeDate(s.last_activity ?? s.start_time)}</CommandMeta>
                </CommandItem>
              )
            })}
          </CommandGroup>
        )}

        {projects.length > 0 && (
          <CommandGroup heading="Projects">
            {projects.map(p => (
              <CommandItem
                key={p.slug}
                value={`/projects/${p.slug}`}
                keywords={[p.display_name, p.slug]}
                onSelect={navigate}
              >
                <FolderOpen className={ICON} />
                <span className="min-w-0 flex-1 truncate">{p.display_name}</span>
                <CommandMeta>{p.session_count} {pluralize(p.session_count, 'session')}</CommandMeta>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {plans.length > 0 && (
          <CommandGroup heading="Plans">
            {plans.map((p, i) => (
              <CommandItem
                key={i}
                value={`/plans#${i}`}
                keywords={[p.name, (p.content ?? '').slice(0, 200)]}
                onSelect={navigate}
              >
                <FileText className={ICON} />
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {memories.length > 0 && (
          <CommandGroup heading="Memory">
            {memories.slice(0, 40).map((m, i) => (
              <CommandItem
                key={i}
                value={`/memory#${i}`}
                keywords={[m.name ?? '', m.description ?? '', (m.body ?? '').slice(0, 100)]}
                onSelect={navigate}
              >
                <Brain className={ICON} />
                <span className="min-w-0 flex-1 truncate">{m.name}</span>
                <CommandMeta>{m.type}</CommandMeta>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>

      <div className="flex items-center gap-3 border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
        <Destination />
        {pending > 0 && <span className="shrink-0 animate-pulse">indexing…</span>}
        <span className="ml-auto flex shrink-0 items-center gap-1">
          <CommandKbd>↑</CommandKbd><CommandKbd>↓</CommandKbd>
          <span className="mr-2">move</span>
          <CommandKbd>↵</CommandKbd>
          <span className="mr-2">open</span>
          <CommandKbd>esc</CommandKbd>
          <span>close</span>
        </span>
      </div>
    </CommandDialog>
  )
}
