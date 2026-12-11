import type { Metadata } from 'next'
import { CostsLab } from '@/components/tap/costs-lab'

export const metadata: Metadata = { title: 'Costs (prototype) · cc-tap' }

export default function CostsLabPage() {
  return <CostsLab />
}
