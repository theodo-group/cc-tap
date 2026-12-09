export interface ContinuationCandidate {
  session_id: string
  project_path?: string
  start_time: string
  last_activity?: string
}

export function findContinuations(sessions: ContinuationCandidate[]): Map<string, string> {
  const byStart = new Map<string, ContinuationCandidate[]>()
  for (const s of sessions) {
    const key = `${s.project_path ?? ''}\u0000${s.start_time}`
    const group = byStart.get(key)
    if (group) group.push(s)
    else byStart.set(key, [s])
  }
  const continues = new Map<string, string>()
  for (const group of byStart.values()) {
    if (group.length < 2) continue
    const ordered = [...group].sort((a, b) =>
      (a.last_activity ?? a.start_time).localeCompare(b.last_activity ?? b.start_time) || a.session_id.localeCompare(b.session_id))
    for (let i = 1; i < ordered.length; i++) continues.set(ordered[i].session_id, ordered[i - 1].session_id)
  }
  return continues
}
