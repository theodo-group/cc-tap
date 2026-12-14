'use client'

import useSWR from 'swr'
import { apiFetch } from '@/lib/base-path'
import { SERIES_COUNT, seriesColor } from '@/lib/series-color'
import type { SearchScope, ToolSearchResult } from '@/lib/tool-search'

export interface ToolFilter {
  query: string
  scope: SearchScope
}

export const FILTER_COLORS = Array.from({ length: SERIES_COUNT }, (_, i) => seriesColor(i))

export function filterColor(index: number): string {
  return FILTER_COLORS[index % FILTER_COLORS.length]
}

const INPUT_FILTER_PARAM = 'f'
const ALL_FILTER_PARAM = 'fr'

export function filterKey(f: ToolFilter): string {
  return `${f.scope}:${f.query.trim().toLowerCase()}`
}

export function filtersFromSearch(search: string): ToolFilter[] {
  const p = new URLSearchParams(search)
  const out: ToolFilter[] = []
  for (const q of p.getAll(INPUT_FILTER_PARAM)) if (q.trim()) out.push({ query: q, scope: 'input' })
  for (const q of p.getAll(ALL_FILTER_PARAM)) if (q.trim()) out.push({ query: q, scope: 'all' })
  return out
}

export function filtersToSearch(search: string, filters: ToolFilter[]): string {
  const p = new URLSearchParams(search)
  p.delete(INPUT_FILTER_PARAM); p.delete(ALL_FILTER_PARAM)
  for (const f of filters) p.append(f.scope === 'all' ? ALL_FILTER_PARAM : INPUT_FILTER_PARAM, f.query)
  const s = p.toString()
  return s ? `?${s}` : ''
}

export function searchUrl(sessionId: string, f: ToolFilter): string {
  const p = new URLSearchParams({ q: f.query.trim() })
  if (f.scope === 'all') p.set('scope', 'all')
  return `/api/sessions/${sessionId}/search?${p}`
}

export type SearchState = { status: 'loading' } | { status: 'error'; error: string } | { status: 'ok'; result: ToolSearchResult }

const cache = new Map<string, Promise<SearchState>>()

function fetchFilter(sessionId: string, f: ToolFilter): Promise<SearchState> {
  const key = `${sessionId}|${filterKey(f)}`
  let p = cache.get(key)
  if (!p) {
    p = apiFetch(searchUrl(sessionId, f))
      .then(async r => {
        if (!r.ok) throw new Error(`API error ${r.status}`)
        return { status: 'ok', result: (await r.json()) as ToolSearchResult } as SearchState
      })
      .catch(err => {
        cache.delete(key)
        return { status: 'error', error: String(err) } as SearchState
      })
    cache.set(key, p)
  }
  return p
}

export function useToolSearches(sessionId: string, filters: ToolFilter[]): Map<string, SearchState> {
  const keys = filters.map(filterKey)
  const swrKey = keys.length ? ['tool-search', sessionId, ...keys] : null
  const { data } = useSWR(swrKey, () => Promise.all(filters.map(f => fetchFilter(sessionId, f))), {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
  })
  const out = new Map<string, SearchState>()
  keys.forEach((k, i) => out.set(k, data?.[i] ?? { status: 'loading' }))
  return out
}
