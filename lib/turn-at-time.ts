export function turnAtTime<T extends { timestamp: string }>(turns: readonly T[], timeMs: number): T | undefined {
  let found: T | undefined
  for (const t of turns) {
    if (new Date(t.timestamp).getTime() > timeMs) break
    found = t
  }
  return found ?? turns[0]
}

export const turnSelector = (uuid: string) => `[data-turn="${uuid}"]`

export function flashTurn(el: HTMLElement): () => void {
  const cls = ['ring-2', 'ring-primary', 'rounded-xl']
  el.scrollIntoView({ block: 'center' })
  el.classList.add(...cls)
  const t = setTimeout(() => el.classList.remove(...cls), 3500)
  return () => { clearTimeout(t); el.classList.remove(...cls) }
}
