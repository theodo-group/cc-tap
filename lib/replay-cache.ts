import { stat } from 'fs/promises'
import { gzipSync } from 'zlib'
import { parseSessionReplay } from '@/lib/replay-parser'
import { processCache } from '@/lib/process-cache'
import pkg from '../package.json'

const MAX_SESSIONS = 3

export interface CachedReplay {
  etag: string
  json: Buffer
  gzip?: Buffer
}

const cache = processCache<string, CachedReplay>('replay-cache')

export async function replayEtag(jsonlPath: string): Promise<string> {
  const { size, mtimeMs } = await stat(jsonlPath)
  const parserVersion = pkg.version
  const logVersion = `${size.toString(36)}-${Math.trunc(mtimeMs).toString(36)}`
  return `"${parserVersion}-${logVersion}"`
}

function markMostRecent(sessionId: string, entry: CachedReplay): void {
  cache.delete(sessionId)
  cache.set(sessionId, entry)
}

export async function cachedReplay(jsonlPath: string, sessionId: string): Promise<CachedReplay> {
  const etag = await replayEtag(jsonlPath)
  const held = cache.get(sessionId)
  if (held?.etag === etag) {
    markMostRecent(sessionId, held)
    return held
  }

  const replay = await parseSessionReplay(jsonlPath, sessionId)
  const entry: CachedReplay = { etag, json: Buffer.from(JSON.stringify(replay)) }
  cache.set(sessionId, entry)
  while (cache.size > MAX_SESSIONS) {
    const oldest = cache.keys().next().value
    if (oldest === undefined) break
    cache.delete(oldest)
  }
  return entry
}

export function gzipOf(entry: CachedReplay): Buffer {
  return (entry.gzip ??= gzipSync(entry.json, { level: 6 }))
}

export function clearReplayCache(): void {
  cache.clear()
}

export function replayCacheState(): Array<{ sessionId: string; etag: string; bytes: number; gzipped: boolean }> {
  return [...cache.entries()].map(([sessionId, e]) => ({
    sessionId, etag: e.etag, bytes: e.json.byteLength, gzipped: e.gzip !== undefined,
  }))
}
