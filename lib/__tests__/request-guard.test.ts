import { describe, expect, it } from 'vitest'
import { machineNames, parseAllowedHosts, rejectRequest, type GuardOptions } from '@/lib/request-guard'

const options: GuardOptions = { allowedHosts: [], machineNames: machineNames('Mareks-MBP') }
const get = (host: string | null, pathname = '/api/settings') => ({ method: 'GET', pathname, host, origin: null })
const write = (host: string, origin: string | null, pathname = '/api/memory') => ({ method: 'PATCH', pathname, host, origin })

describe('rejectRequest', () => {
  it('lets loopback names, IP literals and the machine name through', () => {
    for (const host of ['localhost:3000', '127.0.0.1:3000', '[::1]:3000', '192.168.1.20:3000', 'app.localhost', 'mareks-mbp:3000', 'Mareks-MBP.local:3000']) {
      expect(rejectRequest(get(host), options), host).toBeNull()
    }
  })

  it('refuses a rebound domain name', () => {
    expect(rejectRequest(get('evil.example:3000'), options)).toMatch(/CC_LENS_ALLOWED_HOSTS/)
    expect(rejectRequest(get('localhost.evil.example'), options)).not.toBeNull()
    expect(rejectRequest(get(null), options)).not.toBeNull()
  })

  it('accepts hosts named in CC_LENS_ALLOWED_HOSTS, or any with *', () => {
    expect(rejectRequest(get('hub.internal:3000'), { ...options, allowedHosts: parseAllowedHosts(' Hub.Internal , other ') })).toBeNull()
    expect(rejectRequest(get('demo.vercel.app'), { ...options, allowedHosts: ['*'] })).toBeNull()
  })

  it('refuses cross-origin writes but not same-origin or originless ones', () => {
    expect(rejectRequest(write('localhost:3000', 'http://localhost:3000'), options)).toBeNull()
    expect(rejectRequest(write('localhost:3000', null), options)).toBeNull()
    expect(rejectRequest(write('localhost:3000', 'https://evil.example'), options)).not.toBeNull()
    expect(rejectRequest(write('localhost:3000', 'http://localhost:5173'), options)).not.toBeNull()
    expect(rejectRequest(write('localhost:3000', 'null'), options)).not.toBeNull()
    expect(rejectRequest({ ...write('localhost:3000', 'https://evil.example'), method: 'GET' }, options)).toBeNull()
  })

  it('accepts writes from an origin named in CC_LENS_ALLOWED_HOSTS, as behind a reverse proxy', () => {
    expect(rejectRequest(write('localhost:3000', 'https://relay.example'), { ...options, allowedHosts: ['relay.example'] })).toBeNull()
  })

  it('leaves the token-authenticated team push endpoint to its own check', () => {
    expect(rejectRequest({ method: 'POST', pathname: '/api/team/push', host: 'hub.internal:3000', origin: null }, options)).toBeNull()
  })
})
