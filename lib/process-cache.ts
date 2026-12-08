/**
 * A Map that belongs to the process instead of to the module that asked for it.
 *
 * `next dev` evaluates a server module again after a recompile, and the instances it
 * replaced are not always let go. A cache held in a module-level `const` then exists once
 * per instance: after a day of edits that was several gigabytes of parsed transcripts, and
 * every new instance started cold and parsed the whole history again. Keeping the Map on
 * globalThis leaves one copy, whatever the number of instances.
 *
 * The cost, in development only: entries outlive the code that built them. After changing
 * what a cached value holds, restart the dev server (or bump the cache name) to drop them.
 */
const REGISTRY = Symbol.for('cc-tap.process-caches')

type Registry = Map<string, Map<unknown, unknown>>

export function processCache<K, V>(name: string): Map<K, V> {
  const host = globalThis as { [REGISTRY]?: Registry }
  const registry = host[REGISTRY] ?? (host[REGISTRY] = new Map())
  let cache = registry.get(name)
  if (!cache) {
    cache = new Map()
    registry.set(name, cache)
  }
  return cache as Map<K, V>
}
