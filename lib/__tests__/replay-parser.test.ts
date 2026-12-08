import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import fs from 'fs/promises'
import os from 'os'
import path from 'path'
import { parseSessionReplay } from '@/lib/replay-parser'

const SESSION_ID = 'cafe0000-0000-0000-0000-000000000000'
let file: string

const lines = [
  { type: 'summary', summary: 'Fix the login page', leafUuid: 'u1' },
  { type: 'user', uuid: 'u1', timestamp: '2026-06-01T10:00:00.000Z', message: { content: 'Fix login' } },
  { type: 'system', subtype: 'compact_boundary', uuid: 'b1', timestamp: '2026-06-01T10:05:00.000Z', compactMetadata: { trigger: 'manual', preTokens: 150000 } },
  { type: 'user', uuid: 'c1', isCompactSummary: true, timestamp: '2026-06-01T10:05:01.000Z', message: { content: [{ type: 'text', text: 'This session is being continued. Login fixed.' }] } },
  { type: 'user', uuid: 'u2', timestamp: '2026-06-01T10:06:00.000Z', message: { content: 'Now the signup page' } },
]

beforeAll(async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'replay-parser-'))
  file = path.join(dir, `${SESSION_ID}.jsonl`)
  await fs.writeFile(file, lines.map(l => JSON.stringify(l)).join('\n'))
})

afterAll(async () => {
  await fs.rm(path.dirname(file), { recursive: true, force: true })
})

describe('parseSessionReplay compactions', () => {
  it('takes the summary from the compact-summary line after the boundary, not from a title summary', async () => {
    const replay = await parseSessionReplay(file, SESSION_ID)
    expect(replay.compactions).toHaveLength(1)
    expect(replay.compactions[0]).toMatchObject({
      trigger: 'manual',
      pre_tokens: 150000,
      turn_index: 1,
      summary: 'This session is being continued. Login fixed.',
    })
  })

  it('shows the compact summary on the compaction card instead of as a user message', async () => {
    const replay = await parseSessionReplay(file, SESSION_ID)
    expect(replay.turns.map(t => t.uuid)).toEqual(['u1', 'u2'])
  })

  it('keeps a compaction that ends the transcript, placed after the last turn', async () => {
    const trailing = path.join(path.dirname(file), 'trailing.jsonl')
    await fs.writeFile(trailing, lines.slice(0, 4).map(l => JSON.stringify(l)).join('\n'))
    const replay = await parseSessionReplay(trailing, SESSION_ID)
    expect(replay.turns).toHaveLength(1)
    expect(replay.compactions).toEqual([expect.objectContaining({ turn_index: 1, summary: 'This session is being continued. Login fixed.' })])
  })
})
