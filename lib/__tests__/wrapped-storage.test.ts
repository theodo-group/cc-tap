import { afterEach, describe, expect, it, vi } from 'vitest'
import { readWrapped, subscribeWrapped, wrappedKeys, writeWrapped } from '@/lib/wrapped-storage'

function stubStorage(overrides: Partial<Storage> = {}) {
  const values = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    ...overrides,
  })
}

afterEach(() => vi.unstubAllGlobals())

describe('wrapped storage', () => {
  it('reads back what was written', () => {
    stubStorage()
    writeWrapped(wrappedKeys.seen(2026), '1')
    expect(readWrapped(wrappedKeys.seen(2026))).toBe('1')
    expect(readWrapped(wrappedKeys.seen(2025))).toBeNull()
  })

  it('answers null and drops writes when there is no storage', () => {
    vi.stubGlobal('localStorage', undefined)
    expect(readWrapped(wrappedKeys.name)).toBeNull()
    expect(() => writeWrapped(wrappedKeys.name, 'Ada')).not.toThrow()
  })

  it('does not throw when storage refuses access', () => {
    const refuse = () => { throw new Error('denied') }
    stubStorage({ getItem: refuse, setItem: refuse })
    expect(readWrapped(wrappedKeys.muted)).toBeNull()
    expect(() => writeWrapped(wrappedKeys.muted, '1')).not.toThrow()
  })

  it('tells subscribers about every write until they unsubscribe', () => {
    stubStorage()
    const listener = vi.fn()
    const unsubscribe = subscribeWrapped(listener)
    writeWrapped(wrappedKeys.name, 'Ada')
    expect(listener).toHaveBeenCalledTimes(1)
    unsubscribe()
    writeWrapped(wrappedKeys.name, 'Grace')
    expect(listener).toHaveBeenCalledTimes(1)
  })
})
