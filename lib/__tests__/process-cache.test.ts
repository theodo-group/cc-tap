import { describe, expect, it, vi } from 'vitest'

describe('processCache', () => {
  it('hands every caller of a name the same Map', async () => {
    const { processCache } = await import('@/lib/process-cache')
    const a = processCache<string, number>('test:same')
    a.set('k', 1)
    expect(processCache<string, number>('test:same')).toBe(a)
    expect(processCache<string, number>('test:same').get('k')).toBe(1)
  })

  it('keeps different names apart', async () => {
    const { processCache } = await import('@/lib/process-cache')
    expect(processCache('test:one')).not.toBe(processCache('test:two'))
  })

  it('survives the module being evaluated again, as a dev recompile does', async () => {
    const first = await import('@/lib/process-cache')
    const before = first.processCache<string, number>('test:reload')
    before.set('k', 7)

    vi.resetModules()
    const second = await import('@/lib/process-cache')

    expect(second.processCache).not.toBe(first.processCache)
    expect(second.processCache<string, number>('test:reload')).toBe(before)
    expect(second.processCache<string, number>('test:reload').get('k')).toBe(7)
  })
})
