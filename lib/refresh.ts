import type { Cache } from 'swr'

export async function refreshData(cache: Cache, mutate: (match: () => boolean) => Promise<unknown[]>) {
  const priorErrors = new Map(Array.from(cache.keys(), key => [key, cache.get(key)?.error]))
  await mutate(() => true)
  for (const [key, previous] of priorErrors) {
    const error = cache.get(key)?.error
    if (error !== undefined && error !== previous) {
      throw new Error('Some dashboard data could not be refreshed. Please try again.')
    }
  }
}
