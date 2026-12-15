import type { Metadata } from 'next'
import { OverviewLab } from '@/components/tap/overview-lab'

export const metadata: Metadata = { title: 'Overview (prototype)' }

export default function OverviewLabPage() {
  return <OverviewLab />
}
