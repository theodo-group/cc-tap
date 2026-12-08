export function JsonValue({ value }: { value: unknown }) {
  if (value === null) return <span className="text-muted-foreground">null</span>
  if (typeof value === 'boolean')
    return <span className="text-amber-700 dark:text-[#fbbf24]">{String(value)}</span>
  if (typeof value === 'number')
    return <span className="text-emerald-700 dark:text-[#6ee7b7]">{value}</span>
  if (typeof value === 'string')
    return <span className="text-orange-400 dark:text-[#f9a875]">&quot;{value}&quot;</span>
  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="text-muted-foreground">[]</span>
    return (
      <span>
        <span className="text-muted-foreground">[</span>
        <div className="pl-4">
          {value.map((v, i) => (
            <div key={i}>
              <JsonValue value={v} />
              {i < value.length - 1 && <span className="text-muted-foreground/60">,</span>}
            </div>
          ))}
        </div>
        <span className="text-muted-foreground">]</span>
      </span>
    )
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
    if (entries.length === 0) return <span className="text-muted-foreground">{'{}'}</span>
    return (
      <span>
        <span className="text-muted-foreground">{'{'}</span>
        <div className="pl-4">
          {entries.map(([k, v], i) => (
            <div key={k}>
              <span className="text-muted-foreground">&quot;</span>
              <span className="text-blue-700 dark:text-[#93c5fd]">{k}</span>
              <span className="text-muted-foreground">&quot;</span>
              <span className="text-muted-foreground/60">: </span>
              <JsonValue value={v} />
              {i < entries.length - 1 && <span className="text-muted-foreground/60">,</span>}
            </div>
          ))}
        </div>
        <span className="text-muted-foreground">{'}'}</span>
      </span>
    )
  }
  return <span className="text-foreground">{String(value)}</span>
}

export function inlineJson(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value)
}
