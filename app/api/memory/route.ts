import { NextResponse } from 'next/server'
import fs from 'fs/promises'
import path from 'path'
import { readMemories, claudePath } from '@/lib/claude-reader'

export const dynamic = 'force-dynamic'

export async function GET() {
  const memories = await readMemories()
  return NextResponse.json({ memories })
}

export async function PATCH(req: Request) {
  try {
    const { projectSlug, file, content } = await req.json() as {
      projectSlug?: string
      file?: string
      content?: string
    }

    if (!projectSlug || !file || typeof content !== 'string') {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    if (!file.endsWith('.md')) {
      return NextResponse.json({ error: 'Only .md files allowed' }, { status: 400 })
    }

    if (/[/\\]/.test(projectSlug) || /[/\\]/.test(file)) {
      return NextResponse.json({ error: 'Invalid path' }, { status: 400 })
    }

    const filePath = claudePath('projects', projectSlug, 'memory', file)

    const allowedRoot = claudePath('projects')
    if (!filePath.startsWith(allowedRoot + path.sep)) {
      return NextResponse.json({ error: 'Path outside allowed directory' }, { status: 403 })
    }

    await fs.mkdir(path.dirname(filePath), { recursive: true })
    await fs.writeFile(filePath, content, 'utf-8')
    return NextResponse.json({ ok: true })
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
