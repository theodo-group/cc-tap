'use client'

import { useSyncExternalStore } from 'react'
import useSWR from 'swr'
import { apiFetch } from '@/lib/base-path'

const REFRESH_MS = 30_000

async function fetchJson<T>(path: string): Promise<T> {
  const res = await apiFetch(path)
  if (!res.ok) throw new Error(`${path} answered ${res.status}`)
  return res.json() as Promise<T>
}

export function useApi<T>(path: string | null) {
  return useSWR<T>(path, fetchJson, { refreshInterval: REFRESH_MS, keepPreviousData: true })
}

const wholeDollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const cents = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function money(usd: number): string {
  return Math.abs(usd) >= 100 ? wholeDollars.format(usd) : cents.format(usd)
}

export function percent(fraction: number, digits = 0): string {
  return `${(fraction * 100).toFixed(digits)}%`
}

export function isoDay(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function lastDays(count: number, endDay: string, offsetDays = 0): string[] {
  const end = new Date(`${endDay}T00:00:00`)
  return Array.from({ length: count }, (_, i) => {
    const day = new Date(end.getFullYear(), end.getMonth(), end.getDate() - offsetDays - (count - 1 - i))
    return isoDay(day)
  })
}

const MINUTE_MS = 60_000

function subscribeToClock(onChange: () => void) {
  const id = window.setInterval(onChange, MINUTE_MS)
  return () => window.clearInterval(id)
}

export function useToday(): string | null {
  return useSyncExternalStore(subscribeToClock, () => isoDay(new Date()), () => null)
}

export function timeUntil(ms: number | null, now: number): string {
  if (ms === null) return 'unknown'
  const minutes = Math.max(0, Math.round((ms - now) / 60_000))
  const h = Math.floor(minutes / 60)
  return h > 0 ? `${h}h ${minutes % 60}m` : `${minutes}m`
}

export function dayWindowHref(day: string): string {
  const from = new Date(`${day}T00:00:00`)
  const to = new Date(from.getTime() + 86_400_000 - 1)
  return `/sessions?from=${from.toISOString()}&to=${to.toISOString()}`
}
