import { formatTokens, formatCost } from '@/lib/decode'
import { modelShortId } from '@/lib/model-label'
import type { ModelCostBreakdown } from '@/types/claude'

function shortModel(m: string): string {
  return modelShortId(m) ?? m
}

interface Props {
  models: ModelCostBreakdown[]
}

export function ModelTokenTable({ models }: Props) {
  const totals = models.reduce((acc, m) => ({
    input: acc.input + m.input_tokens,
    output: acc.output + m.output_tokens,
    cacheWrite: acc.cacheWrite + m.cache_write_tokens,
    cacheRead: acc.cacheRead + m.cache_read_tokens,
    cost: acc.cost + m.estimated_cost,
  }), { input: 0, output: 0, cacheWrite: 0, cacheRead: 0, cost: 0 })

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px] font-mono">
        <thead>
          <tr className="border-b border-border">
            {['Model', 'Input', 'Output', 'Cache W', 'Cache R', 'Cost'].map(h => (
              <th key={h} className={`py-2 text-[12px] font-bold text-muted-foreground uppercase tracking-wider ${h === 'Model' ? 'text-left' : 'text-right'}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {models.map(m => (
            <tr key={m.model} className="border-b border-border/30 hover:bg-muted/50 transition-colors">
              <td className="py-2 text-foreground/80">
                {shortModel(m.model)}
                {m.priced_as && (
                  <span className="ml-2 text-[11px] text-tap-warn" title={`No price entry: charged at ${m.priced_as} rates`}>
                    est.
                  </span>
                )}
              </td>
              <td className="py-2 text-right text-tap-series-2">{formatTokens(m.input_tokens)}</td>
              <td className="py-2 text-right text-primary">{formatTokens(m.output_tokens)}</td>
              <td className="py-2 text-right text-tap-series-4">{formatTokens(m.cache_write_tokens)}</td>
              <td className="py-2 text-right text-tap-good">{formatTokens(m.cache_read_tokens)}</td>
              <td className="py-2 text-right text-primary font-bold">{formatCost(m.estimated_cost)}</td>
            </tr>
          ))}
          <tr className="border-t border-border font-bold">
            <td className="py-2 text-muted-foreground">TOTAL</td>
            <td className="py-2 text-right text-tap-series-2">{formatTokens(totals.input)}</td>
            <td className="py-2 text-right text-primary">{formatTokens(totals.output)}</td>
            <td className="py-2 text-right text-tap-series-4">{formatTokens(totals.cacheWrite)}</td>
            <td className="py-2 text-right text-tap-good">{formatTokens(totals.cacheRead)}</td>
            <td className="py-2 text-right text-primary">{formatCost(totals.cost)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}
