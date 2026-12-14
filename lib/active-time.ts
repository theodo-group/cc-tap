export const ACTIVE_GAP_LIMIT_MS = 15 * 60_000

export function activeMinutes(times: Iterable<number>): number {
  const sorted = [...times].sort((a, b) => a - b)
  let activeMs = 0
  for (let i = 1; i < sorted.length; i++) {
    const gap = sorted[i] - sorted[i - 1]
    if (gap <= ACTIVE_GAP_LIMIT_MS) activeMs += gap
  }
  return activeMs / 60_000
}
