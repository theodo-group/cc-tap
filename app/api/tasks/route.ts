import { NextResponse } from 'next/server'
import path from 'path'
import {
  readTaskSessions,
  type TaskSession,
  listProjectSlugs,
  listProjectJSONLFiles,
} from '@/lib/claude-reader'
import { slugToPath } from '@/lib/decode'

export const dynamic = 'force-dynamic'

type ClientTaskSession = Pick<TaskSession, 'sessionId' | 'tasks' | 'mtime'> & { project: string | null }

function toClientTaskSession(session: TaskSession, projectSlug: string | undefined): ClientTaskSession {
  return {
    sessionId: session.sessionId,
    tasks: session.tasks,
    mtime: session.mtime,
    project: projectSlug ? slugToPath(projectSlug) : null,
  }
}

export async function GET() {
  const [sessions, slugs] = await Promise.all([readTaskSessions(), listProjectSlugs()])

  const projectBySession = new Map<string, string>()
  await Promise.all(
    slugs.map(async (slug) => {
      const files = await listProjectJSONLFiles(slug)
      for (const f of files) projectBySession.set(path.basename(f, '.jsonl'), slug)
    })
  )

  return NextResponse.json({
    sessions: sessions.map((s) => toClientTaskSession(s, projectBySession.get(s.sessionId))),
  })
}
