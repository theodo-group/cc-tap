import os from 'node:os'
import { NextResponse, type NextRequest } from 'next/server'
import { machineNames, parseAllowedHosts, rejectRequest, type GuardOptions } from '@/lib/request-guard'

const options: GuardOptions = {
  allowedHosts: parseAllowedHosts(process.env.CC_LENS_ALLOWED_HOSTS),
  machineNames: machineNames(os.hostname()),
}

export function proxy(request: NextRequest) {
  const reason = rejectRequest(
    {
      method: request.method,
      pathname: request.nextUrl.pathname,
      host: request.headers.get('host'),
      origin: request.headers.get('origin'),
    },
    options,
  )
  return reason ? NextResponse.json({ error: reason }, { status: 403 }) : NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image).*)'],
}
