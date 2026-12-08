export type DateRange = { from?: Date; to?: Date }

export type CompleteDateRange = { from: Date; to: Date }

export type RangeClick =
  | { kind: 'start'; start: Date }
  | { kind: 'complete'; range: CompleteDateRange }

export function clickRangeDay(pendingStart: Date | null, day: Date): RangeClick {
  if (!pendingStart) return { kind: 'start', start: day }
  const range = day < pendingStart ? { from: day, to: pendingStart } : { from: pendingStart, to: day }
  return { kind: 'complete', range }
}
