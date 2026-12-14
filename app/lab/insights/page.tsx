import type { Metadata } from 'next'
import { InsightsLab } from '@/components/tap/insights-lab'

export const metadata: Metadata = { title: 'Insights (prototype) · cc-tap' }

export default function InsightsLabPage() {
  return <InsightsLab />
}
