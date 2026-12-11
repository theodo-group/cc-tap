export const SERIES_COUNT = 6

/** The chart colour for the nth series, cycling through the six `--tap-series-*` tokens */
export function seriesColor(index: number): string {
  return `var(--tap-series-${(index % SERIES_COUNT) + 1})`
}
