import fs from 'fs/promises'
import path from 'path'

export async function dirSize(dirPath: string): Promise<number> {
  let entries
  try {
    entries = await fs.readdir(dirPath, { withFileTypes: true })
  } catch {
    return 0
  }
  const sizes = await Promise.all(entries.map(e => entrySize(path.join(dirPath, e.name), e.isDirectory())))
  return sizes.reduce((a, b) => a + b, 0)
}

export async function entrySize(fullPath: string, isDirectory: boolean): Promise<number> {
  if (isDirectory) return dirSize(fullPath)
  try {
    return (await fs.stat(fullPath)).size
  } catch {
    return 0
  }
}
