import { useState } from 'react'

type ReaderChoice = 'untouched' | 'open' | 'closed'

export function useSearchDisclosure(holdsSearchTerm: boolean): { open: boolean; toggle: () => void } {
  const [choice, setChoice] = useState<ReaderChoice>('untouched')
  const open = choice === 'untouched' ? holdsSearchTerm : choice === 'open'
  return { open, toggle: () => setChoice(open ? 'closed' : 'open') }
}
