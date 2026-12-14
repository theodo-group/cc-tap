import type { ModelUsage, ReportedCost, SessionMeta, SessionMetrics, SessionSlice, SessionsWindowSummary } from '@/types/claude'
import { activeMinutes } from '@/lib/active-time'
import { agentsCost, costOfUsage, estimateTotalCostFromModel, requestMultiplier, sessionCost, type RequestTerms } from '@/lib/pricing'
import { intersectsWindow, type TimeWindow } from '@/lib/time-window'

export const NO_MODEL = ''

export interface TurnLedger {
  timeMs: Float64Array
  modelIndex: Uint8Array
  input: Float64Array
  output: Float64Array
  cacheRead: Float64Array
  cacheWrite: Float64Array
  cacheWrite1h: Float64Array
  toolCalls: Uint16Array
  isAgent: Uint8Array
  terms: Uint8Array
  models: string[]
  userTimeMs: Float64Array
}

export const TERM_FAST = 1
export const TERM_US = 2

export function termsFlags(usage: Record<string, unknown> | undefined): number {
  return (usage?.speed === 'fast' ? TERM_FAST : 0) | (usage?.inference_geo === 'us' ? TERM_US : 0)
}

export function flagsTerms(flags: number): RequestTerms {
  return { speed: flags & TERM_FAST ? 'fast' : undefined, inferenceGeo: flags & TERM_US ? 'us' : undefined }
}

export class LedgerBuilder {
  private timeMs: number[] = []
  private modelIndex: number[] = []
  private input: number[] = []
  private output: number[] = []
  private cacheRead: number[] = []
  private cacheWrite: number[] = []
  private cacheWrite1h: number[] = []
  private toolCalls: number[] = []
  private isAgent: number[] = []
  private terms: number[] = []
  private userTimeMs: number[] = []
  private models: string[] = []
  private indexByModel = new Map<string, number>()

  private indexOf(model: string): number {
    let i = this.indexByModel.get(model)
    if (i === undefined) {
      i = this.models.length
      this.models.push(model)
      this.indexByModel.set(model, i)
    }
    return i
  }

  addTurn(t: {
    ts: number; model: string; input: number; output: number
    cacheRead: number; cacheWrite: number; cacheWrite1h?: number; toolCalls: number; isAgent?: boolean
    terms?: number
  }): number {
    if (!Number.isFinite(t.ts)) return -1
    this.timeMs.push(t.ts)
    this.modelIndex.push(this.indexOf(t.model))
    this.input.push(t.input)
    this.output.push(t.output)
    this.cacheRead.push(t.cacheRead)
    this.cacheWrite.push(t.cacheWrite)
    this.cacheWrite1h.push(t.cacheWrite1h ?? 0)
    this.toolCalls.push(Math.min(t.toolCalls, 0xffff))
    this.isAgent.push(t.isAgent ? 1 : 0)
    this.terms.push(t.terms ?? 0)
    return this.timeMs.length - 1
  }

  growTurn(i: number, d: { input: number; output: number; cacheRead: number; cacheWrite: number; cacheWrite1h?: number; toolCalls: number; terms?: number }): void {
    if (i < 0 || i >= this.timeMs.length) return
    this.input[i] += d.input
    this.output[i] += d.output
    this.cacheRead[i] += d.cacheRead
    this.cacheWrite[i] += d.cacheWrite
    this.cacheWrite1h[i] += d.cacheWrite1h ?? 0
    this.toolCalls[i] = Math.min(this.toolCalls[i] + d.toolCalls, 0xffff)
    this.terms[i] |= d.terms ?? 0
  }

  addUser(ts: number): void {
    if (Number.isFinite(ts)) this.userTimeMs.push(ts)
  }

  appendAgent(l: TurnLedger, unknownModel: string): void {
    this.append(l, m => (m === NO_MODEL ? unknownModel : m), true)
  }

  private append(l: TurnLedger, rename: (model: string) => string, asAgent: boolean): void {
    const remap = l.models.map(m => this.indexOf(rename(m)))
    for (let i = 0; i < l.timeMs.length; i++) {
      this.timeMs.push(l.timeMs[i])
      this.modelIndex.push(remap[l.modelIndex[i]])
      this.input.push(l.input[i])
      this.output.push(l.output[i])
      this.cacheRead.push(l.cacheRead[i])
      this.cacheWrite.push(l.cacheWrite[i])
      this.cacheWrite1h.push(l.cacheWrite1h[i])
      this.toolCalls.push(l.toolCalls[i])
      this.isAgent.push(asAgent ? 1 : l.isAgent[i])
      this.terms.push(l.terms[i])
    }
  }

  build(): TurnLedger {
    return {
      timeMs: Float64Array.from(this.timeMs),
      modelIndex: Uint8Array.from(this.modelIndex),
      input: Float64Array.from(this.input),
      output: Float64Array.from(this.output),
      cacheRead: Float64Array.from(this.cacheRead),
      cacheWrite: Float64Array.from(this.cacheWrite),
      cacheWrite1h: Float64Array.from(this.cacheWrite1h),
      toolCalls: Uint16Array.from(this.toolCalls),
      isAgent: Uint8Array.from(this.isAgent),
      terms: Uint8Array.from(this.terms),
      models: [...this.models],
      userTimeMs: Float64Array.from(this.userTimeMs),
    }
  }

  static from(l: TurnLedger, rename: (model: string) => string = m => m): LedgerBuilder {
    const b = new LedgerBuilder()
    b.append(l, rename, false)
    b.userTimeMs = Array.from(l.userTimeMs)
    return b
  }
}

export function hasModeledTurns(l: TurnLedger): boolean {
  for (let i = 0; i < l.timeMs.length; i++) {
    if (l.isAgent[i] === 0 && l.models[l.modelIndex[i]] !== NO_MODEL) return true
  }
  return false
}

export type { SessionMetrics, SessionSlice }

export interface LedgerMetrics extends SessionMetrics {
  agent_model_usage: Record<string, ModelUsage>
}

function emptyUsage(): ModelUsage {
  return { inputTokens: 0, outputTokens: 0, cacheReadInputTokens: 0, cacheCreationInputTokens: 0, costUSD: 0, webSearchRequests: 0 }
}

function addUsage(target: Record<string, ModelUsage>, model: string, input: number, output: number, cacheRead: number, cacheWrite: number, cacheWrite1h: number): void {
  const u = target[model] ?? (target[model] = emptyUsage())
  u.inputTokens += input; u.outputTokens += output; u.cacheReadInputTokens += cacheRead; u.cacheCreationInputTokens += cacheWrite
  u.cacheCreation1hInputTokens = (u.cacheCreation1hInputTokens ?? 0) + cacheWrite1h
}

function perModelFactors(whole: Record<string, number>, reported: ReportedCost): Record<string, number> {
  const factor: Record<string, number> = {}
  for (const [model, estimate] of Object.entries(whole)) {
    const own = reported.by_model[model]
    factor[model] = own !== undefined && own > 0 && estimate > 0 ? own / estimate : 1
  }
  return factor
}

function sessionScale(whole: Record<string, number>, factor: Record<string, number>, reportedTotal: number): number | null {
  let calibrated = 0
  for (const [model, estimate] of Object.entries(whole)) calibrated += estimate * factor[model]
  return calibrated <= 0 ? null : reportedTotal / calibrated
}

function calibration(whole: Record<string, number>, reported: ReportedCost): ((model: string) => number) | null {
  const factor = perModelFactors(whole, reported)
  const scale = sessionScale(whole, factor, reported.total)
  if (scale === null) return null
  return model => (factor[model] ?? 1) * scale
}

function turnEstimate(l: TurnLedger, i: number, model: string): number {
  return estimateTotalCostFromModel(model, {
    inputTokens: l.input[i], outputTokens: l.output[i], cacheReadInputTokens: l.cacheRead[i],
    cacheCreationInputTokens: l.cacheWrite[i], cacheCreation1hInputTokens: l.cacheWrite1h[i],
    costUSD: 0, webSearchRequests: 0,
  })
}

function turnMultiplier(l: TurnLedger, i: number, model: string): number {
  return requestMultiplier(model, l.input[i] + l.cacheRead[i] + l.cacheWrite[i], flagsTerms(l.terms[i]))
}

function turnPremium(l: TurnLedger, i: number, model: string): number {
  const m = turnMultiplier(l, i, model)
  return m === 1 ? 0 : turnEstimate(l, i, model) * (m - 1)
}

export function ledgerCost(l: TurnLedger, unknownModel: string): number {
  let total = 0
  for (let i = 0; i < l.timeMs.length; i++) {
    const model = l.models[l.modelIndex[i]] || unknownModel
    total += turnEstimate(l, i, model) * turnMultiplier(l, i, model)
  }
  return total
}

function estimates(usage: Record<string, ModelUsage>, premium: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [model, u] of Object.entries(usage)) out[model] = estimateTotalCostFromModel(model, u) + (premium[model] ?? 0)
  return out
}

function price(usage: Record<string, ModelUsage>, estimate: Record<string, number>, scale: (model: string) => number): void {
  for (const [model, u] of Object.entries(usage)) u.costUSD = (estimate[model] ?? 0) * scale(model)
}

function costsOf(usage: Record<string, ModelUsage>): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [model, u] of Object.entries(usage)) out[model] = u.costUSD
  return out
}

export function ledgerMetrics(l: TurnLedger, w: TimeWindow | null, durationMinutes: number, reported: ReportedCost | null = null): LedgerMetrics {
  let input = 0, output = 0, cacheRead = 0, cacheWrite = 0
  let assistantCount = 0, toolCalls = 0, agentsTokens = 0
  const modelUsage: Record<string, ModelUsage> = {}
  const agentUsage: Record<string, ModelUsage> = {}
  const premium: Record<string, number> = {}
  const agentPremium: Record<string, number> = {}

  for (let i = 0; i < l.timeMs.length; i++) {
    const t = l.timeMs[i]
    if (w && (t < w.from || t > w.to)) continue
    const agent = l.isAgent[i] === 1
    const ti = l.input[i], to = l.output[i], tr = l.cacheRead[i], tw = l.cacheWrite[i], tw1h = l.cacheWrite1h[i]
    input += ti; output += to; cacheRead += tr; cacheWrite += tw
    if (agent) {
      agentsTokens += ti + to + tr + tw
    } else {
      assistantCount++
      toolCalls += l.toolCalls[i]
    }
    const model = l.models[l.modelIndex[i]]
    if (model !== NO_MODEL) {
      addUsage(modelUsage, model, ti, to, tr, tw, tw1h)
      if (agent) addUsage(agentUsage, model, ti, to, tr, tw, tw1h)
      const extra = turnPremium(l, i, model)
      if (extra > 0) {
        premium[model] = (premium[model] ?? 0) + extra
        if (agent) agentPremium[model] = (agentPremium[model] ?? 0) + extra
      }
    }
  }

  let userCount = 0
  const activity: number[] = []
  for (let i = 0; i < l.userTimeMs.length; i++) {
    const t = l.userTimeMs[i]
    if (!w || (t >= w.from && t <= w.to)) {
      userCount++
      activity.push(t)
    }
  }
  for (let i = 0; i < l.timeMs.length; i++) {
    const t = l.timeMs[i]
    if (!w || (t >= w.from && t <= w.to)) activity.push(t)
  }

  const estimate = estimates(modelUsage, premium)
  const wholeEstimate = w ? costsOf(ledgerMetrics(l, null, durationMinutes).model_usage) : estimate
  const calibrated = reported && calibration(wholeEstimate, reported)
  price(modelUsage, estimate, calibrated || (() => 1))
  price(agentUsage, estimates(agentUsage, agentPremium), calibrated || (() => 1))
  const fallBackToReportedCosts = reported && !calibrated && !w
  if (fallBackToReportedCosts) {
    for (const [model, cost] of Object.entries(reported.by_model)) (modelUsage[model] ??= emptyUsage()).costUSD = cost
  }

  const totals = { input_tokens: input, output_tokens: output, cache_read_input_tokens: cacheRead, cache_creation_input_tokens: cacheWrite }
  return {
    ...totals,
    user_message_count: userCount,
    orchestrator_assistant_message_count: assistantCount,
    orchestrator_tool_calls: toolCalls,
    duration_minutes: durationMinutes,
    active_minutes: activeMinutes(activity),
    agents_tokens: agentsTokens,
    agents_cost: costOfUsage(agentUsage),
    model_usage: modelUsage,
    agent_model_usage: agentUsage,
    estimated_cost: costOfUsage(modelUsage, totals),
  }
}

export function sessionMetrics(s: SessionMeta & { estimated_cost?: number }): SessionMetrics {
  let agentsTokens = 0
  for (const u of Object.values(s.agent_model_usage ?? {})) {
    agentsTokens += u.inputTokens + u.outputTokens + u.cacheReadInputTokens + u.cacheCreationInputTokens
  }
  return {
    input_tokens: s.input_tokens ?? 0,
    output_tokens: s.output_tokens ?? 0,
    cache_read_input_tokens: s.cache_read_input_tokens ?? 0,
    cache_creation_input_tokens: s.cache_creation_input_tokens ?? 0,
    user_message_count: s.user_message_count ?? 0,
    orchestrator_assistant_message_count: s.assistant_message_count ?? 0,
    orchestrator_tool_calls: Object.values(s.tool_counts ?? {}).reduce((a, c) => a + c, 0),
    duration_minutes: s.duration_minutes ?? 0,
    active_minutes: s.active_minutes ?? s.duration_minutes ?? 0,
    agents_tokens: agentsTokens,
    agents_cost: agentsCost(s),
    model_usage: s.model_usage ?? {},
    estimated_cost: s.estimated_cost ?? sessionCost(s),
  }
}

export function metricTokens(m: SessionMetrics): number {
  return m.input_tokens + m.output_tokens + m.cache_read_input_tokens + m.cache_creation_input_tokens
}

export interface LedgeredSession<S extends SessionMeta = SessionMeta> {
  session: S
  ledger: TurnLedger
}

export function sliceSession({ session: s, ledger }: LedgeredSession, w: TimeWindow): SessionSlice | null {
  const start = new Date(s.start_time).getTime()
  const end = s.last_activity ? new Date(s.last_activity).getTime() : start
  if (!intersectsWindow(start, end, w)) return null

  const partial = start < w.from || end > w.to
  const durationMinutes = Math.max(0, Math.min(end, w.to) - Math.max(start, w.from)) / 60_000
  const { agent_model_usage: _agents, ...metrics } = ledgerMetrics(ledger, w, durationMinutes, s.reported_cost ?? null)
  return { from: w.from, to: w.to, partial, ...metrics }
}

export function summarizeWindow(w: TimeWindow, slices: SessionSlice[]): SessionsWindowSummary {
  let tokens = 0
  let cost = 0
  for (const s of slices) {
    tokens += metricTokens(s)
    cost += s.estimated_cost
  }
  return { from: w.from, to: w.to, sessions: slices.length, tokens, cost }
}
