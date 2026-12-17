'use client'

import useSWR from 'swr'
import { apiFetch, proxyStatusPath } from '@/lib/base-path'
import type { ProxyStatus } from '@/lib/proxy-control'

async function fetchStatus(path: string): Promise<ProxyStatus> {
  const response = await apiFetch(path)
  if (!response.ok) throw new Error(`API error ${response.status}`)
  return response.json()
}

export function useProxyStatus(refreshInterval = 0) {
  return useSWR(proxyStatusPath, fetchStatus, { refreshInterval })
}
