import { describe, it, expect } from 'vitest'
import { createStoryClock } from '@/lib/story-clock'

/** A clock driven by hand: `advance` moves real time and runs one frame per 10 ms. */
function harness() {
  let time = 0
  let nextId = 1
  const frames = new Map<number, () => void>()
  const clock = createStoryClock(
    () => time,
    cb => { frames.set(nextId, cb); return nextId++ },
    id => { frames.delete(id) },
  )
  function advance(ms: number) {
    for (let t = 0; t < ms; t += 10) {
      time += 10
      const due = Array.from(frames.entries())
      frames.clear()
      for (const [, cb] of due) cb()
    }
  }
  return { clock, advance }
}

describe('story clock', () => {
  it('fires a timer once, when its time has come', () => {
    const { clock, advance } = harness()
    let fired = 0
    clock.later(() => fired++, 100)
    advance(90)
    expect(fired).toBe(0)
    advance(20)
    expect(fired).toBe(1)
    advance(500)
    expect(fired).toBe(1)
  })

  it('does not run timers while paused, and resumes where it stopped', () => {
    const { clock, advance } = harness()
    let fired = 0
    clock.later(() => fired++, 100)
    advance(60)
    clock.setPaused(true)
    advance(5000)
    expect(fired).toBe(0)
    expect(clock.now()).toBe(60)
    clock.setPaused(false)
    advance(30)
    expect(fired).toBe(0)
    advance(20)
    expect(fired).toBe(1)
  })

  it('does not fire a cancelled timer', () => {
    const { clock, advance } = harness()
    let fired = 0
    const cancel = clock.later(() => fired++, 50)
    cancel()
    advance(200)
    expect(fired).toBe(0)
  })

  it('repeats on an interval until cancelled, skipping paused time', () => {
    const { clock, advance } = harness()
    let ticks = 0
    const cancel = clock.every(() => ticks++, 100)
    advance(350)
    expect(ticks).toBe(3)
    clock.setPaused(true)
    advance(1000)
    expect(ticks).toBe(3)
    clock.setPaused(false)
    advance(100)
    expect(ticks).toBe(4)
    cancel()
    advance(500)
    expect(ticks).toBe(4)
  })
})
