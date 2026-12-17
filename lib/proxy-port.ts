import type { ProxyStatus } from '@/types/inspector'

export function listeningProxyPort(status: ProxyStatus | undefined): number | null {
  return status?.running && status.port ? status.port : null
}
