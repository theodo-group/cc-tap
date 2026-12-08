import type { ProxyStatus } from '@/lib/proxy-control'

export function listeningProxyPort(status: ProxyStatus | undefined): number | null {
  return status?.running && status.port ? status.port : null
}
