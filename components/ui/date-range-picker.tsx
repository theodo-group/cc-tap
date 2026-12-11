'use client'

import { useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { format } from 'date-fns'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Calendar } from '@/components/ui/calendar'
import { clickRangeDay, type CompleteDateRange, type DateRange } from '@/lib/date-range'

export type { DateRange }

interface Props {
  value: DateRange
  onChange: (range: CompleteDateRange) => void
  placeholder?: string
  align?: 'start' | 'end'
  maxDate?: Date
  className?: string
}

/** The range calendar on its own: the first click starts a range, the second completes it and calls onChange */
export function DateRangeCalendar({ value, onChange, maxDate }: Pick<Props, 'value' | 'onChange' | 'maxDate'>) {
  const [pendingStart, setPendingStart] = useState<Date | null>(null)
  return (
    <Calendar
      mode="range"
      selected={pendingStart ? { from: pendingStart, to: undefined } : { from: value.from, to: value.to }}
      defaultMonth={value.from}
      onSelect={(_, day) => {
        const click = clickRangeDay(pendingStart, day)
        if (click.kind === 'start') {
          setPendingStart(click.start)
          return
        }
        setPendingStart(null)
        onChange(click.range)
      }}
      disabled={{ after: maxDate ?? new Date() }}
      initialFocus
    />
  )
}

export function DateRangePicker({ value, onChange, placeholder = 'Pick a date', align = 'end', maxDate, className }: Props) {
  const [open, setOpen] = useState(false)
  const complete = !!(value.from && value.to)
  const label = complete
    ? `${format(value.from!, 'MMM d')} – ${format(value.to!, 'MMM d, yyyy')}`
    : placeholder

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant={complete ? 'default' : 'outline'} size="sm" className={`gap-2 ${className ?? ''}`}>
          <CalendarDays className="w-3.5 h-3.5" />
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align={align}>
        <DateRangeCalendar value={value} maxDate={maxDate} onChange={range => { onChange(range); setOpen(false) }} />
      </PopoverContent>
    </Popover>
  )
}
