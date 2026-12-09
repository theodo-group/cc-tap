export type DeltaTone = 'good' | 'bad' | 'neutral'

export type GoodDirection = 'up' | 'down' | 'none'

export const NEUTRAL_DELTA_PCT = 0.5

export function deltaTone(changePct: number | undefined, goodWhen: GoodDirection = 'up'): DeltaTone {
  if (changePct === undefined || !Number.isFinite(changePct) || goodWhen === 'none') return 'neutral'
  if (Math.abs(changePct) < NEUTRAL_DELTA_PCT) return 'neutral'
  const wentUp = changePct > 0
  return wentUp === (goodWhen === 'up') ? 'good' : 'bad'
}
