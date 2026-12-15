import { GitBranch } from 'lucide-react'
import { devServerLabel, type DevServer } from '@/lib/dev-server'

const HAZARD_STRIPES = 'bg-[repeating-linear-gradient(-45deg,var(--tap-warn)_0_8px,var(--scrim)_8px_16px)]'

export function DevServerMarker({ devServer }: { devServer: DevServer }) {
  return (
    <>
      <div aria-hidden className={`pointer-events-none fixed inset-x-0 top-0 z-50 h-1 ${HAZARD_STRIPES}`} />
      <div className="pointer-events-none fixed bottom-0 right-0 z-50 hidden max-w-[50vw] items-center gap-1.5 rounded-tl-md bg-scrim/70 px-2 backdrop-blur-sm py-1 font-mono text-[10px] leading-4 text-[var(--tap-warn)] md:flex">
        <span className="font-bold tracking-widest">DEV</span>
        {devServer.branch && (
          <>
            <GitBranch aria-hidden className="size-3 shrink-0" />
            <span className="truncate">{devServerLabel(devServer)}</span>
          </>
        )}
      </div>
    </>
  )
}
