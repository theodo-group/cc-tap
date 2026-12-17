import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

beforeEach(() => {
  vi.resetModules()
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

async function fetchedUrl(basePath: string | undefined, path: string) {
  vi.stubEnv('CC_TAP_BASE_PATH', basePath ?? '')
  const fetch = vi.fn(async () => new Response('{}'))
  vi.stubGlobal('fetch', fetch)
  const { apiFetch } = await import('../base-path')
  await apiFetch(path, { method: 'POST' })
  return fetch.mock.calls[0]
}

describe('apiFetch', () => {
  it('asks for the path as written when cc-tap is built for the root', async () => {
    expect(await fetchedUrl(undefined, '/api/sessions?from=1')).toEqual(['/api/sessions?from=1', { method: 'POST' }])
  })

  it('asks for the path under the prefix cc-tap is built for', async () => {
    expect(await fetchedUrl('/relay/cc-tap', '/api/sessions?from=1')).toEqual(['/relay/cc-tap/api/sessions?from=1', { method: 'POST' }])
  })
})

describe('server disconnection', () => {
  const probe = '/api/proxy/status'

  it('aborts concurrent reads and blocks new requests until the page reloads', async () => {
    vi.stubEnv('CC_TAP_BASE_PATH', '/tools')
    const fetch = vi.fn(async (url: string, init: RequestInit) => {
      if (url === '/tools' + probe) return new Response(null, { status: 410 })
      return new Promise<Response>((_, reject) => {
        init.signal?.addEventListener('abort', () => reject(init.signal?.reason))
      })
    })
    vi.stubGlobal('fetch', fetch)
    const { apiFetch, disconnectSignal } = await import('../base-path')
    const onDisconnect = vi.fn()
    disconnectSignal.addEventListener('abort', onDisconnect)
    const polls = Promise.allSettled([
      apiFetch('/api/live'),
      apiFetch('/api/sessions', { signal: new AbortController().signal }),
    ])

    expect((await apiFetch(probe)).status).toBe(410)
    expect(await polls).toMatchObject([
      { status: 'rejected', reason: { name: 'AbortError' } },
      { status: 'rejected', reason: { name: 'AbortError' } },
    ])
    await expect(apiFetch(probe)).rejects.toMatchObject({ name: 'AbortError' })
    await expect(apiFetch('/api/live')).rejects.toMatchObject({ name: 'AbortError' })
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(onDisconnect).toHaveBeenCalledOnce()

    vi.resetModules()
    const reloaded = await import('../base-path')
    fetch.mockResolvedValueOnce(new Response('{}'))
    expect((await reloaded.apiFetch(probe)).ok).toBe(true)
  })

  it('lets a caller cancel one request without disconnecting the dashboard', async () => {
    const caller = new AbortController()
    const fetch = vi.fn(async (_url: string, init: RequestInit) => {
      init.signal?.throwIfAborted()
      return new Response('{}')
    })
    vi.stubGlobal('fetch', fetch)
    const { apiFetch } = await import('../base-path')
    caller.abort()
    await expect(apiFetch('/api/live', { signal: caller.signal })).rejects.toMatchObject({ name: 'AbortError' })
    expect((await apiFetch(probe)).ok).toBe(true)
  })

  it.each([
    ['/api/sessions/deleted', 410],
    [probe, 503],
    [probe, 502],
    [probe, 401],
  ] as const)('keeps polling after %s returns %i', async (path, status) => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status })).mockResolvedValueOnce(new Response('{}'))
    vi.stubGlobal('fetch', fetch)
    const { apiFetch } = await import('../base-path')
    expect((await apiFetch(path)).status).toBe(status)
    expect((await apiFetch(probe)).ok).toBe(true)
  })
})
