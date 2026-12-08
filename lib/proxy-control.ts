import fs from 'node:fs'
import path from 'node:path'
import net from 'node:net'
import { spawn } from 'node:child_process'
import { stateDir, statePath } from '@/lib/state-dir'

const pidFile = () => statePath('proxy.json')

export interface ProxyState {
  pid: number
  port: number
  startedAt: number
}

export interface ProxyStatus {
  running: boolean
  pid?: number
  port?: number
  startedAt?: number
}

export function findFreePort(start = 8089): Promise<number> {
  return new Promise((resolve, reject) => {
    const tryPort = (p: number) => {
      const server = net.createServer()
      server.unref()
      server.on('error', () => {
        if (p < start + 100) tryPort(p + 1)
        else reject(new Error(`no free port near ${start}`))
      })
      server.listen(p, '127.0.0.1', () => {
        server.close(() => resolve(p))
      })
    }
    tryPort(start)
  })
}

function readState(): ProxyState | null {
  try {
    if (!fs.existsSync(pidFile())) return null
    return JSON.parse(fs.readFileSync(pidFile(), 'utf8')) as ProxyState
  } catch {
    return null
  }
}

function writeState(s: ProxyState): void {
  fs.mkdirSync(stateDir(), { recursive: true })
  fs.writeFileSync(pidFile(), JSON.stringify(s, null, 2))
}

function clearState(): void {
  try { fs.unlinkSync(pidFile()) } catch {}
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    const err = e as NodeJS.ErrnoException
    // EPERM means process exists but we can't signal it — still alive
    return err.code === 'EPERM'
  }
}

export function reconcileProxyStatus(): ProxyStatus {
  const s = readState()
  if (!s) return { running: false }
  if (!isAlive(s.pid)) {
    clearState()
    return { running: false }
  }
  return { running: true, pid: s.pid, port: s.port, startedAt: s.startedAt }
}

export async function startProxy(): Promise<ProxyState> {
  const existing = reconcileProxyStatus()
  if (existing.running) {
    return { pid: existing.pid!, port: existing.port!, startedAt: existing.startedAt! }
  }

  const port = await findFreePort(8089)
  const script = resolveProxyScript()
  if (!script) {
    throw new Error(`proxy/server.js not found in cwd or ${stateDir()}`)
  }

  // --disable-warning=ExperimentalWarning: the proxy uses node:sqlite, which
  // prints an ExperimentalWarning to stderr on load. Suppress it so it doesn't
  // surface as a spurious error in the proxy's logs.
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', script], {
    detached: true,
    stdio: 'ignore',
    env: proxyEnv(port),
  })
  child.unref()

  if (!child.pid) {
    throw new Error('failed to spawn proxy (no PID)')
  }

  const ok = await waitForListen(port, 2000)
  if (!ok) {
    try { process.kill(child.pid, 'SIGTERM') } catch {}
    throw new Error(`proxy spawned (pid=${child.pid}) but did not bind to :${port} within 2s`)
  }

  const state: ProxyState = { pid: child.pid, port, startedAt: Date.now() }
  writeState(state)
  return state
}

export function stopProxy(): { stopped: boolean; pid?: number } {
  const s = readState()
  if (!s) return { stopped: false }
  try {
    process.kill(s.pid, 'SIGTERM')
  } catch {}
  clearState()
  return { stopped: true, pid: s.pid }
}

export function proxyEnv(port: number): NodeJS.ProcessEnv {
  return { ...process.env, CC_LENS_PROXY_PORT: String(port), CC_LENS_CONFIG_DIR: stateDir() }
}

function resolveProxyScript(): string | null {
  const cwdPath = path.join(process.cwd(), 'proxy', 'server.js')
  if (fs.existsSync(cwdPath)) return cwdPath
  const cachePath = statePath('proxy', 'server.js')
  if (fs.existsSync(cachePath)) return cachePath
  return null
}

function waitForListen(port: number, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  return new Promise(resolve => {
    const tryConnect = () => {
      const sock = net.createConnection(port, '127.0.0.1')
      sock.once('connect', () => {
        sock.destroy()
        resolve(true)
      })
      sock.once('error', () => {
        sock.destroy()
        if (Date.now() >= deadline) resolve(false)
        else setTimeout(tryConnect, 75)
      })
    }
    tryConnect()
  })
}
