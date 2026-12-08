import { describe, it, expect } from 'vitest'
import { listeningProxyPort } from '@/lib/proxy-port'

describe('listeningProxyPort', () => {
  it('returns the port of a running proxy', () => {
    expect(listeningProxyPort({ running: true, pid: 42, port: 8089, startedAt: 1 })).toBe(8089)
  })

  it('returns null when the proxy is stopped, even with a stale port', () => {
    expect(listeningProxyPort({ running: false })).toBeNull()
    expect(listeningProxyPort({ running: false, port: 8089 })).toBeNull()
  })

  it('returns null when the status is unknown or has no port', () => {
    expect(listeningProxyPort(undefined)).toBeNull()
    expect(listeningProxyPort({ running: true })).toBeNull()
  })
})
