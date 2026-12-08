import { describe, it, expect } from 'vitest'
import { searchIndex, buildReplayIndex, narrowsFrom, matchTurnParts, turnParts, listOccurrences } from '@/lib/replay-search'
import { searchTerms, type SearchOptions } from '@/lib/search-query'
import type { ReplayTurn } from '@/types/claude'

const turn = (p: Partial<ReplayTurn>): ReplayTurn => ({
  uuid: 'u', parentUuid: null, type: 'assistant', timestamp: '2026-01-01T00:00:00Z', text: '', ...p,
} as ReplayTurn)

describe('turnParts', () => {
  it('lists an assistant turn as its card shows it: thinking, each call header and input, then text', () => {
    const parts = turnParts(turn({ text: 'hello', thinking_text: 'pondering', tool_calls: [{ id: 't1', name: 'Bash', input: { command: 'ls -la' } }] }))
    expect(parts).toEqual([
      { part: 'thinking', text: 'pondering' },
      { part: 'call:t1', text: 'Bash ls -la' },
      { part: 'input:t1', text: '{\n  "command": "ls -la"\n}' },
      { part: 'text', text: 'hello' },
    ])
  })

  it('lists a user turn as its text, then each tool result by call id', () => {
    const parts = turnParts(turn({ type: 'user', text: 'go', tool_results: [{ tool_use_id: 't1', content: 'done', is_error: false }] }))
    expect(parts).toEqual([{ part: 'text', text: 'go' }, { part: 'result:t1', text: 'done' }])
  })

  it('leaves out empty parts', () => {
    expect(turnParts(turn({ text: '', thinking_text: '' }))).toEqual([])
  })
})

describe('searchIndex', () => {
  const turns = [
    turn({ uuid: 'a', text: 'Install the dependencies' }),
    turn({ uuid: 'b', type: 'user', text: 'the build is broken' }),
    turn({ uuid: 'c', text: 'Fixed the broken build step' }),
  ]

  it('returns every matching turn in conversation order', () => {
    const hits = searchIndex(buildReplayIndex(turns), 'broken')
    expect(hits.map(h => h.uuid)).toEqual(['b', 'c'])
    expect(hits[0].index).toBe(1)
  })

  it('needs every term to match', () => {
    expect(searchIndex(buildReplayIndex(turns), 'broken install')).toEqual([])
    expect(searchIndex(buildReplayIndex(turns), 'broken build').map(h => h.uuid)).toEqual(['b', 'c'])
  })

  it('matches a phrase only as that phrase', () => {
    expect(searchIndex(buildReplayIndex(turns), '"broken build"').map(h => h.uuid)).toEqual(['c'])
  })

  it('matches loosely when the term has no exact hit', () => {
    const hits = searchIndex(buildReplayIndex(turns), 'depncies')
    expect(hits.map(h => h.uuid)).toEqual(['a'])
  })

  it('is case-insensitive by default', () => {
    expect(searchIndex(buildReplayIndex(turns), 'INSTALL').map(h => h.uuid)).toEqual(['a'])
  })

  it('keeps the case of the query when asked, and matches on it', () => {
    expect(searchTerms('Install THE', { caseSensitive: true })).toEqual(['Install', 'THE'])
    expect(searchIndex(buildReplayIndex(turns), 'Install', { caseSensitive: true }).map(h => h.uuid)).toEqual(['a'])
    expect(searchIndex(buildReplayIndex(turns), 'install', { caseSensitive: true })).toEqual([])
    expect(searchIndex(buildReplayIndex(turns), 'INSTALL', { caseSensitive: true })).toEqual([])
  })

  it('matches a case-sensitive phrase as that phrase', () => {
    expect(searchIndex(buildReplayIndex(turns), '"broken build"', { caseSensitive: true }).map(h => h.uuid)).toEqual(['c'])
    expect(searchIndex(buildReplayIndex(turns), '"Broken Build"', { caseSensitive: true })).toEqual([])
  })

  it('takes the whole query as one text in exact mode', () => {
    expect(searchTerms('the broken build', { exact: true })).toEqual(['the broken build'])
    expect(searchIndex(buildReplayIndex(turns), 'the broken build', { exact: true }).map(h => h.uuid)).toEqual(['c'])
    expect(searchIndex(buildReplayIndex(turns), 'the broken build').map(h => h.uuid)).toEqual(['b', 'c'])
    expect(searchIndex(buildReplayIndex(turns), 'build broken', { exact: true })).toEqual([])
  })

  it('never matches loosely in exact mode', () => {
    expect(searchIndex(buildReplayIndex(turns), 'depncies').map(h => h.uuid)).toEqual(['a'])
    expect(searchIndex(buildReplayIndex(turns), 'depncies', { exact: true })).toEqual([])
  })

  it('keeps the quotes typed in exact mode: they are text like any other', () => {
    expect(searchTerms('"broken build"', { exact: true })).toEqual(['"broken build"'])
    expect(searchIndex(buildReplayIndex(turns), '"broken build"', { exact: true })).toEqual([])
  })

  it('returns nothing for a blank query', () => {
    expect(searchIndex(buildReplayIndex(turns), '  ')).toEqual([])
  })
})

describe('buildReplayIndex', () => {
  const turns = [
    turn({ uuid: 'a', text: 'Install the Dependencies' }),
    turn({ uuid: 'b', type: 'user', text: 'the build\nis broken' }),
  ]

  it('answers the same as an index built for that one query', () => {
    const kept = buildReplayIndex(turns)
    for (const options of [{}, { exact: true }, { caseSensitive: true }, { exact: true, caseSensitive: true }]) {
      for (const q of ['install', 'Install', 'the build is', 'broken', 'zzz']) {
        expect(searchIndex(kept, q, options)).toEqual(searchIndex(buildReplayIndex(turns), q, options))
      }
    }
  })

  it('folds the text at build time, and holds one copy for the default search', () => {
    const index = buildReplayIndex(turns)
    expect(index.lowered.texts[1]).toBe('the build is broken')
    expect(index.cased).toBeUndefined()
  })

  it('holds the cased copy only while the case toggle is on', () => {
    const index = buildReplayIndex(turns)
    searchIndex(index, 'Install', { caseSensitive: true })
    expect(index.cased).toBeDefined()
    searchIndex(index, 'install')
    expect(index.cased).toBeUndefined()
  })

  it('finds a term across what was a line break, in both modes', () => {
    const index = buildReplayIndex(turns)
    expect(searchIndex(index, 'the build is', { exact: true }).map(h => h.uuid)).toEqual(['b'])
    expect(searchIndex(index, '"build is broken"').map(h => h.uuid)).toEqual(['b'])
  })
})

describe('matchTurnParts', () => {
  const withTools = turn({
    uuid: 'z',
    text: 'Ran the check',
    thinking_text: 'weighing the parity report',
    tool_calls: [
      { id: 't1', name: 'Bash', input: { command: 'make ci-verify' } },
      { id: 't2', name: 'Read', input: { file_path: 'README.md' } },
    ],
  })
  const resultTurn = turn({
    uuid: 'r',
    type: 'user',
    tool_results: [{ tool_use_id: 't1', content: 'EXIT=1\nconflict in LabRepository.php', is_error: true }],
  })

  it('says which parts hold the terms and leaves the others out', () => {
    const m = matchTurnParts(withTools, 'ci-verify', { exact: true })
    expect(m.text).toBe(false)
    expect(m.thinking).toBe(false)
    expect([...m.inputs]).toEqual(['t1'])
    expect([...m.results]).toEqual([])
  })

  it('finds a term in the thinking and in the text', () => {
    expect(matchTurnParts(withTools, 'parity', { exact: true }).thinking).toBe(true)
    expect(matchTurnParts(withTools, 'Ran the check', { exact: true }).text).toBe(true)
  })

  it('marks the tool result of a user turn by its call id, and not the call that asked for it', () => {
    expect([...matchTurnParts(resultTurn, 'LabRepository', { exact: true }).results]).toEqual(['t1'])
    expect([...matchTurnParts(withTools, 'LabRepository', { exact: true }).results]).toEqual([])
  })

  it('matches a phrase that breaks a line inside a result', () => {
    expect([...matchTurnParts(resultTurn, 'EXIT=1 conflict', { exact: true }).results]).toEqual(['t1'])
  })

  it('is empty for a blank query', () => {
    const m = matchTurnParts(withTools, '  ')
    expect(m.text || m.thinking || m.inputs.size > 0 || m.results.size > 0).toBe(false)
  })
})

describe('narrowing a search with the one before it', () => {
  const many = [
    turn({ uuid: 'a', text: 'verify the build' }),
    turn({ uuid: 'b', text: 'verify very carefully' }),
    turn({ uuid: 'c', text: 'nothing here' }),
    turn({ uuid: 'd', text: 'verify v2 of the plan' }),
  ]
  const exact = { exact: true }

  it('gives the same hits as a full scan, letter after letter', () => {
    const narrowed = buildReplayIndex(many)
    for (const q of ['v', 've', 'ver', 'veri', 'verify', 'verify v']) {
      const fresh = searchIndex(buildReplayIndex(many), q, exact)
      expect(searchIndex(narrowed, q, exact)).toEqual(fresh)
    }
  })

  it('only narrows when the query grows in the same exact mode', () => {
    const previous = { query: 'verify', options: { exact: true }, hits: [] }
    expect(narrowsFrom(previous, 'verify v', { exact: true })).toBe(true)
    expect(narrowsFrom(previous, 'verif', { exact: true })).toBe(false)
    expect(narrowsFrom(previous, 'verify v', { exact: false })).toBe(false)
    expect(narrowsFrom(previous, 'verify v', { exact: true, caseSensitive: true })).toBe(false)
    expect(narrowsFrom(undefined, 'verify', { exact: true })).toBe(false)
  })

  it('goes back to the full text when the query is cut back', () => {
    const index = buildReplayIndex(many)
    expect(searchIndex(index, 'verify v', exact).map(h => h.uuid)).toEqual(['b', 'd'])
    expect(searchIndex(index, 'verify', exact).map(h => h.uuid)).toEqual(['a', 'b', 'd'])
  })
})

describe('a tool result in the search', () => {
  const call = turn({ uuid: 'a', tool_calls: [{ id: 't1', name: 'Bash', input: { command: 'npm test' } }] })
  const result = turn({ uuid: 'r', type: 'user', tool_results: [{ tool_use_id: 't1', content: 'case 638: keeps the total', is_error: true }] })

  it('counts once, on the user turn that carries it', () => {
    const index = buildReplayIndex([call, result])
    const hits = searchIndex(index, 'case 638: keeps', { exact: true })
    expect(hits.map(h => h.uuid)).toEqual(['r'])
    expect(listOccurrences(index, hits, 'case 638: keeps', { exact: true })).toEqual([
      { index: 1, uuid: 'r', part: 'result:t1', ordinal: 0 },
    ])
  })
})

describe('listOccurrences', () => {
  const exact = { exact: true }
  const occurrences = (turns: ReplayTurn[], query: string, options: SearchOptions = exact, budget?: number) => {
    const index = buildReplayIndex(turns)
    return listOccurrences(index, searchIndex(index, query, options), query, options, budget)
  }

  it('steps through every occurrence, not every turn', () => {
    const tall = turn({ uuid: 'r', type: 'user', tool_results: [{ tool_use_id: 't1', content: 'a stale token\nok\na stale token\na stale token', is_error: false }] })
    const found = occurrences([turn({ uuid: 'a', text: 'rejects a stale token' }), tall], 'a stale token')
    expect(found.map(o => [o.uuid, o.part, o.ordinal])).toEqual([
      ['a', 'text', 0],
      ['r', 'result:t1', 0],
      ['r', 'result:t1', 1],
      ['r', 'result:t1', 2],
    ])
  })

  it('follows the card order inside a turn: thinking, call header, tool input, then text', () => {
    const t = turn({ uuid: 'a', text: 'flaky', thinking_text: 'flaky? flaky.', tool_calls: [{ id: 't1', name: 'Bash', input: { command: 'grep flaky' } }] })
    expect(occurrences([t], 'flaky').map(o => [o.part, o.ordinal])).toEqual([
      ['thinking', 0], ['thinking', 1], ['call:t1', 0], ['input:t1', 0], ['text', 0],
    ])
  })

  it('counts a command once in the call header and once in the input it shows', () => {
    const t = turn({ uuid: 'a', tool_calls: [{ id: 't1', name: 'Bash', input: { command: 'echo token token' } }] })
    expect(occurrences([t], 'token').map(o => [o.part, o.ordinal])).toEqual([
      ['call:t1', 0], ['call:t1', 1], ['input:t1', 0], ['input:t1', 1],
    ])
  })

  it('counts only the part of a long command the call header shows', () => {
    const command = `${'x'.repeat(70)} token`
    const t = turn({ uuid: 'a', tool_calls: [{ id: 't1', name: 'Bash', input: { command } }] })
    expect(occurrences([t], 'token').map(o => o.part)).toEqual(['input:t1'])
  })

  it('finds a tool by the name its header shows', () => {
    const t = turn({ uuid: 'a', tool_calls: [{ id: 't1', name: 'mcp__github__create_pr', input: {} }] })
    expect(occurrences([t], 'github · create_pr').map(o => o.part)).toEqual(['call:t1'])
    expect(occurrences([t], 'mcp__github')).toEqual([])
  })

  it('indexes a file result as the path and note its card shows, not the raw message', () => {
    const path = `/Users/dev/${'deep/'.repeat(25)}cart.ts`
    const t = turn({ uuid: 'r', type: 'user', tool_results: [{ tool_use_id: 't1', content: `The file ${path} has been updated successfully.`, is_error: false }] })
    expect(occurrences([t], 'has been updated')).toEqual([])
    expect(occurrences([t], path)).toEqual([])
    expect(occurrences([t], '/Users/…/cart.ts')).toEqual([{ index: 0, uuid: 'r', part: 'result:t1', ordinal: 0 }])
  })

  it('orders the terms of a word-by-word search by where they appear', () => {
    const found = occurrences([turn({ uuid: 'a', text: 'beta alpha beta' })], 'alpha beta', {})
    expect(found.map(o => o.ordinal)).toEqual([0, 1, 2])
    expect(found).toHaveLength(3)
  })

  it('never counts a phrase that only spans two parts', () => {
    const t = turn({ uuid: 'a', type: 'user', text: 'the end', tool_results: [{ tool_use_id: 't1', content: 'start here', is_error: false }] })
    expect(occurrences([t], 'end start')).toEqual([{ index: 0, uuid: 'a', part: 'text', ordinal: 0 }])
  })

  it('keeps a loose match reachable as one stop on its turn', () => {
    expect(occurrences([turn({ uuid: 'a', text: 'Install the dependencies' })], 'depncies', {})).toEqual([
      { index: 0, uuid: 'a', part: 'text', ordinal: 0 },
    ])
  })

  it('matches the case when asked', () => {
    const turns = [turn({ uuid: 'a', text: 'Token token TOKEN' })]
    expect(occurrences(turns, 'token')).toHaveLength(3)
    expect(occurrences(turns, 'token', { exact: true, caseSensitive: true })).toHaveLength(1)
  })

  it('past the budget, keeps the first occurrence of every later turn', () => {
    const turns = [turn({ uuid: 'a', text: 'x x x x' }), turn({ uuid: 'b', text: 'x x' }), turn({ uuid: 'c', text: 'x' })]
    expect(occurrences(turns, 'x', exact, 3).map(o => [o.uuid, o.ordinal])).toEqual([
      ['a', 0], ['a', 1], ['a', 2], ['b', 0], ['c', 0],
    ])
  })

  it('is empty for a blank query', () => {
    expect(occurrences([turn({ uuid: 'a', text: 'x' })], '  ')).toEqual([])
  })
})
