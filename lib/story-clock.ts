export interface StoryClock {
  now(): number
  setPaused(paused: boolean): void
  later(fn: () => void, ms: number): () => void
  every(fn: () => void, ms: number): () => void
}

export function createStoryClock(
  time: () => number = () => performance.now(),
  requestFrame: (cb: () => void) => number = cb => requestAnimationFrame(cb),
  cancelFrame: (id: number) => void = id => cancelAnimationFrame(id),
): StoryClock {
  let paused = false
  let pausedAt = 0
  let lost = 0

  const now = () => (paused ? pausedAt : time()) - lost

  function later(fn: () => void, ms: number): () => void {
    const due = now() + ms
    let frame = requestFrame(function check() {
      if (now() >= due) fn()
      else frame = requestFrame(check)
    })
    return () => cancelFrame(frame)
  }

  function every(fn: () => void, ms: number): () => void {
    let cancel = later(function fire() {
      fn()
      cancel = later(fire, ms)
    }, ms)
    return () => cancel()
  }

  return {
    now,
    later,
    every,
    setPaused(next) {
      if (next === paused) return
      if (next) pausedAt = time()
      else lost += time() - pausedAt
      paused = next
    },
  }
}
