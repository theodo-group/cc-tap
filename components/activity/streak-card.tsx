import { pluralize } from '@/lib/decode'

interface Props {
  current: number
  longest: number
  totalActiveDays: number
  mostActiveDay: string
  mostActiveDayMsgs: number
}

export function StreakCard({ current, longest, totalActiveDays, mostActiveDay, mostActiveDayMsgs }: Props) {
  return (
    <div className="grid grid-cols-2 gap-3 text-[13px]">
      <div className="border border-border rounded-sm p-3 bg-card">
        <p className="text-muted-foreground uppercase tracking-wider text-[12px] mb-1">Current Streak</p>
        <p className="text-2xl font-bold text-primary">{current}</p>
        <p className="text-muted-foreground/60 text-[12px]">consecutive days</p>
      </div>
      <div className="border border-border rounded-sm p-3 bg-card">
        <p className="text-muted-foreground uppercase tracking-wider text-[12px] mb-1">Longest Streak</p>
        <p className="text-2xl font-bold text-tap-series-2">{longest}</p>
        <p className="text-muted-foreground/60 text-[12px]">consecutive days</p>
      </div>
      <div className="border border-border rounded-sm p-3 bg-card">
        <p className="text-muted-foreground uppercase tracking-wider text-[12px] mb-1">Active Days</p>
        <p className="text-2xl font-bold text-foreground">{totalActiveDays}</p>
        <p className="text-muted-foreground/60 text-[12px]">total days with activity</p>
      </div>
      {mostActiveDay && (
        <div className="border border-border rounded-sm p-3 bg-card">
          <p className="text-muted-foreground uppercase tracking-wider text-[12px] mb-1">Most Active Day</p>
          <p className="text-sm font-bold text-tap-good">{mostActiveDay}</p>
          <p className="text-muted-foreground/60 text-[12px]">{mostActiveDayMsgs.toLocaleString()} {pluralize(mostActiveDayMsgs, 'message')}</p>
        </div>
      )}
    </div>
  )
}
