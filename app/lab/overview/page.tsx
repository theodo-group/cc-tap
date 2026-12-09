import type { Metadata } from 'next'
import { OverviewLab } from '@/components/tap/overview-lab'

export const metadata: Metadata = { title: 'Overview (prototype) · cc-tap' }

export default function OverviewLabPage() {
  return <OverviewLab />
}
