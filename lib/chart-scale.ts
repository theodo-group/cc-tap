const NICE_FRACTIONS = [1, 2, 2.5, 5, 10]

export interface AxisScale {
  ticks: number[]
  max: number
  step: number
}

export function niceStep(roughStep: number): number {
  if (!(roughStep > 0) || !Number.isFinite(roughStep)) return 1
  const magnitude = 10 ** Math.floor(Math.log10(roughStep))
  const fraction = roughStep / magnitude
  const nice = NICE_FRACTIONS.find(f => fraction <= f + 1e-9) ?? 10
  return nice * magnitude
}

export function niceScale(dataMax: number, targetTickCount = 5): AxisScale {
  const intervals = Math.max(1, targetTickCount - 1)
  if (!(dataMax > 0) || !Number.isFinite(dataMax)) return { ticks: [0, 1], max: 1, step: 1 }
  const step = niceStep(dataMax / intervals)
  const max = Math.ceil(dataMax / step - 1e-9) * step
  const ticks: number[] = []
  for (let i = 0; i * step <= max + step / 1e6; i++) ticks.push(roundTo(i * step, step))
  return { ticks, max: ticks[ticks.length - 1], step }
}

export function scaleWithIntervals(dataMax: number, intervals: number, { wholeSteps = false }: { wholeSteps?: boolean } = {}): AxisScale {
  const count = Math.max(1, Math.round(intervals))
  const rough = dataMax > 0 && Number.isFinite(dataMax) ? dataMax / count : 1
  const step = wholeSteps ? Math.max(1, niceStep(Math.ceil(rough))) : niceStep(rough)
  const ticks = Array.from({ length: count + 1 }, (_, i) => roundTo(i * step, step))
  return { ticks, max: ticks[count], step }
}

function roundTo(value: number, step: number): number {
  const decimals = Math.max(0, -Math.floor(Math.log10(step)) + 1)
  return Number(value.toFixed(decimals))
}

function decimalsToShow(step: number): number {
  for (let d = 0; d < 3; d++) {
    const shifted = step * 10 ** d
    if (Math.abs(shifted - Math.round(shifted)) < 1e-9) return d
  }
  return 3
}

const UNITS: Array<{ size: number; suffix: string }> = [
  { size: 1e9, suffix: 'B' },
  { size: 1e6, suffix: 'M' },
  { size: 1e3, suffix: 'k' },
]

export function formatAxisValue(value: number, step: number, { prefix = '' }: { prefix?: string } = {}): string {
  const sign = value < 0 ? '-' : ''
  const abs = Math.abs(value)
  const unit = UNITS.find(u => abs >= u.size) ?? { size: 1, suffix: '' }
  const scaledStep = step / unit.size
  const decimals = decimalsToShow(scaledStep)
  const scaled = abs / unit.size
  const text = scaled.toFixed(decimals).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1')
  return `${sign}${prefix}${text}${unit.suffix}`
}

const OUTLIER_MIN_SAMPLES = 8
const OUTLIER_PERCENTILE = 0.95
const OUTLIER_RATIO = 2

/** The value an axis can stop at so a few extreme values do not flatten the rest, or null when nothing stands that far out. */
export function outlierCeiling(values: number[]): number | null {
  const positive = values.filter(v => v > 0).sort((a, b) => a - b)
  if (positive.length < OUTLIER_MIN_SAMPLES) return null
  const typical = positive[Math.floor((positive.length - 1) * OUTLIER_PERCENTILE)]
  const limit = typical * OUTLIER_RATIO
  if (positive[positive.length - 1] <= limit) return null
  return positive.findLast(v => v <= limit) ?? typical
}

/** Indexes of the values above `ceiling`, keeping the highest of any that sit fewer than `minGap` positions apart. */
export function spacedPeaks(values: number[], ceiling: number, minGap: number): number[] {
  const kept: number[] = []
  const highestFirst = values
    .map((value, index) => ({ value, index }))
    .filter(({ value }) => value > ceiling)
    .sort((a, b) => b.value - a.value)
  for (const { index } of highestFirst) {
    if (kept.every(k => Math.abs(k - index) >= minGap)) kept.push(index)
  }
  return kept.sort((a, b) => a - b)
}
