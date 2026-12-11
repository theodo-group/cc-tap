import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SESSION_TABLE_VIEW,
  formatDayAndTime,
  formatTimeOfDay,
  groupKeepingOrder,
  localeUses24Hour,
  parseSessionTableView,
} from '../session-table-view'

describe('parseSessionTableView', () => {
  it('falls back to the default view when nothing usable is stored', () => {
    expect(parseSessionTableView(null)).toEqual(DEFAULT_SESSION_TABLE_VIEW)
    expect(parseSessionTableView('{not json')).toEqual(DEFAULT_SESSION_TABLE_VIEW)
    expect(parseSessionTableView('null')).toEqual(DEFAULT_SESSION_TABLE_VIEW)
  })

  it('keeps stored choices and fills in columns the stored view does not know', () => {
    const view = parseSessionTableView(JSON.stringify({ columns: { tokens: false, tool_calls: true }, hour24: true }))
    expect(view.columns).toEqual({ ...DEFAULT_SESSION_TABLE_VIEW.columns, tokens: false, tool_calls: true })
    expect(view.hour24).toBe(true)
  })

  it('reads density, grouping and cost bars, and defaults each when missing or invalid', () => {
    const view = parseSessionTableView(JSON.stringify({ density: 'compact', groupBy: 'project', costBars: false, activityStrip: true }))
    expect(view).toMatchObject({ density: 'compact', groupBy: 'project', costBars: false, activityStrip: true })
    expect(parseSessionTableView(JSON.stringify({ density: 'tiny', groupBy: 'week', costBars: 'off' })))
      .toMatchObject({ density: 'comfortable', groupBy: 'day', costBars: true, activityStrip: false })
  })

  it('ignores values of the wrong type and unknown columns', () => {
    const view = parseSessionTableView(JSON.stringify({ columns: { cost: 'no', gauge: true }, hour24: 'yes' }))
    expect(view).toEqual(DEFAULT_SESSION_TABLE_VIEW)
  })
})

describe('groupKeepingOrder', () => {
  it('gathers each group where its first item stands and keeps the order inside it', () => {
    const sessions = [
      { id: 1, project: 'delta' },
      { id: 2, project: 'cc-tap' },
      { id: 3, project: 'delta' },
      { id: 4, project: 'gamma' },
      { id: 5, project: 'cc-tap' },
    ]
    expect(groupKeepingOrder(sessions, s => s.project).map(s => s.id)).toEqual([1, 3, 2, 5, 4])
    expect(groupKeepingOrder([], () => '')).toEqual([])
  })
})

describe('time of day', () => {
  const afternoon = new Date(2026, 11, 11, 14, 5).toISOString()
  const morning = new Date(2026, 11, 11, 9, 5).toISOString()

  it('formats on a 12-hour or a 24-hour clock', () => {
    expect(formatTimeOfDay(afternoon, false)).toBe('2:05 PM')
    expect(formatTimeOfDay(afternoon, true)).toBe('14:05')
    expect(formatTimeOfDay(morning, true)).toBe('09:05')
    expect(formatDayAndTime(afternoon, true)).toBe('Dec 11, 14:05')
  })

  it('reads the clock a locale uses', () => {
    expect(localeUses24Hour('en-US')).toBe(false)
    expect(localeUses24Hour('fr-FR')).toBe(true)
  })
})
