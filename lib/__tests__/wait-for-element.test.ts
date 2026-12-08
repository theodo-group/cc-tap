import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { waitForElement } from '@/lib/wait-for-element'

const FRAME_MS = 16

function rootWhere(find: () => HTMLElement | null): ParentNode {
  return { querySelector: find } as unknown as ParentNode
}

describe('waitForElement', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), FRAME_MS))
    vi.stubGlobal('cancelAnimationFrame', (id: ReturnType<typeof setTimeout>) => clearTimeout(id))
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('calls back once the element appears under the root', () => {
    let el: HTMLElement | null = null
    const onFound = vi.fn()
    waitForElement(rootWhere(() => el), '[data-turn="a"]', 1000, onFound)
    vi.advanceTimersByTime(FRAME_MS * 3)
    expect(onFound).not.toHaveBeenCalled()
    el = {} as HTMLElement
    vi.advanceTimersByTime(FRAME_MS)
    expect(onFound).toHaveBeenCalledWith(el)
    vi.advanceTimersByTime(FRAME_MS * 3)
    expect(onFound).toHaveBeenCalledTimes(1)
  })

  it('stops looking after the timeout', () => {
    const find = vi.fn(() => null)
    waitForElement(rootWhere(find), '[data-turn="a"]', FRAME_MS * 4, vi.fn())
    vi.advanceTimersByTime(FRAME_MS * 20)
    const calls = find.mock.calls.length
    expect(calls).toBeLessThanOrEqual(6)
    vi.advanceTimersByTime(FRAME_MS * 20)
    expect(find).toHaveBeenCalledTimes(calls)
  })

  it('stops looking when cancelled', () => {
    const find = vi.fn(() => null)
    const cancel = waitForElement(rootWhere(find), '[data-turn="a"]', 1000, vi.fn())
    vi.advanceTimersByTime(FRAME_MS)
    cancel()
    const calls = find.mock.calls.length
    vi.advanceTimersByTime(FRAME_MS * 10)
    expect(find).toHaveBeenCalledTimes(calls)
  })
})
