export const SERIES_COUNT = 6

export function seriesColor(index: number): string {
  return `var(--tap-series-${(index % SERIES_COUNT) + 1})`
}
