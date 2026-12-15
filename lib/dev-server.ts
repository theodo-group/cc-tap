import { execFileSync } from 'node:child_process'
import { cache } from 'react'

export interface DevServer {
  branch: string | null
}

function checkedOutBranch(): string | null {
  try {
    const branch = execFileSync('git', ['branch', '--show-current'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 1000,
    }).trim()
    return branch || null
  } catch {
    return null
  }
}

export const readDevServer = cache((): DevServer | null => {
  if (process.env.NODE_ENV !== 'development') return null
  return { branch: checkedOutBranch() }
})

export function devServerLabel({ branch }: DevServer): string {
  return branch ?? 'dev'
}

export interface SiteTitle {
  default: string
  template: string
}

export function devServerTitle(title: SiteTitle, devServer: DevServer | null): SiteTitle {
  if (!devServer) return title
  const label = devServerLabel(devServer)
  return { default: `🚧 ${title.default} · ${label}`, template: `🚧 %s · ${label}` }
}
