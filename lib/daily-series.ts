const DAY_MS = 86_400_000

function parseDay(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`)
}

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export function fillDailyGaps<T extends { date: string }>(rows: T[], emptyDay: (date: string) => T): T[] {
  if (rows.length === 0) return []
  const byDate = new Map(rows.map(r => [r.date, r]))
  const dates = [...byDate.keys()].sort()
  const filled: T[] = []
  for (let t = parseDay(dates[0]).getTime(); t <= parseDay(dates[dates.length - 1]).getTime(); t += DAY_MS) {
    const date = isoDay(new Date(t))
    filled.push(byDate.get(date) ?? emptyDay(date))
  }
  return filled
}

export function formatDayLabel(iso: string): string {
  return parseDay(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}
