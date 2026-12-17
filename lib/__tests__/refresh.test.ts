import type { Cache } from 'swr'
import { describe, expect, it, vi } from 'vitest'
import { refreshData } from '../refresh'

describe('refreshData', () => {
  it.each([502, 503])('reports a %i even when SWR returns the cached data', async status => {
    const cache: Cache = new Map()
    cache.set('/api/stats', { data: 42 })
    const mutate = vi.fn(async () => {
      cache.set('/api/stats', { data: 42, error: new Error(String(status)) })
      return [42]
    })

    await expect(refreshData(cache, mutate)).rejects.toThrow('could not be refreshed')
    expect(cache.get('/api/stats')?.data).toBe(42)
  })

  it('reports a failed panel even if the status probe succeeded', async () => {
    const cache: Cache = new Map()
    cache.set('/api/proxy/status', { data: {} })
    cache.set('/api/stats', { data: 42 })
    const mutate = vi.fn(async () => {
      cache.set('/api/proxy/status', { data: {} })
      cache.set('/api/stats', { data: 42, error: new Error('Unavailable') })
      return [{}, 42]
    })

    await expect(refreshData(cache, mutate)).rejects.toThrow('could not be refreshed')
  })

  it('ignores a previous error while a panel remounts after recovery', async () => {
    const cache: Cache = new Map()
    const error = new Error('Previous failure')
    cache.set('/api/live', { error })
    const mutate = vi.fn(async () => {
      cache.set('/api/live', { error, isValidating: true })
      return [undefined]
    })

    await expect(refreshData(cache, mutate)).resolves.toBeUndefined()
  })

  it('allows recovery even if an inactive page still has an old error', async () => {
    const cache: Cache = new Map()
    cache.set('/api/stats', { error: new Error('Unavailable') })
    cache.set('/api/projects', { error: new Error('Previous page') })
    const mutate = vi.fn(async () => {
      cache.set('/api/stats', { data: 42 })
      return [42, undefined]
    })

    await expect(refreshData(cache, mutate)).resolves.toBeUndefined()
    expect(mutate).toHaveBeenCalledOnce()
  })
})
