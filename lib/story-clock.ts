/** A clock that can stand still, and timers that run on it.
 *
 *  The Wrapped story is a timeline of reveals. Pausing has to stop all of it,
 *  not only what is on screen: a `setTimeout` keeps counting behind a pause,
 *  so a reveal paused half-way would have finished by the time it is resumed.
 *  Timers made here are checked once a frame against story time instead, and
 *  story time does not move while the clock is paused. */
export interface StoryClock {
  /** Milliseconds of story time: real time minus everything spent paused */
  now(): number
  setPaused(paused: boolean): void
  /** `setTimeout` on story time. Returns the cancel function. */
  later(fn: () => void, ms: number): () => void
  /** `setInterval` on story time. Returns the cancel function. */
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
