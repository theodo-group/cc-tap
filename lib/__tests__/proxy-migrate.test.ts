import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { migrate, APPEND_ONLY_MIGRATIONS } from '../../proxy/migrate.js'

const version = (db: DatabaseSync) => (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version
const columns = (db: DatabaseSync) => (db.prepare('PRAGMA table_info(captures)').all() as Array<{ name: string }>).map(c => c.name)

describe('proxy migrate', () => {
  it('creates the schema on a new database', () => {
    const db = new DatabaseSync(':memory:')
    migrate(db)
    expect(version(db)).toBe(APPEND_ONLY_MIGRATIONS.length)
    expect(columns(db)).toContain('request_id')
  })

  it('adopts a database created before versioning without losing rows', () => {
    const db = new DatabaseSync(':memory:')
    db.exec(APPEND_ONLY_MIGRATIONS[0])
    db.exec(`INSERT INTO captures (request_id, timestamp, method, path, request_body_path, request_body_bytes) VALUES ('r1', 1, 'POST', '/v1/messages', 'p', 1)`)
    migrate(db)
    expect(version(db)).toBe(APPEND_ONLY_MIGRATIONS.length)
    expect(db.prepare('SELECT COUNT(*) AS n FROM captures').get()).toEqual({ n: 1 })
  })

  it('runs only the steps a database has not run, once each', () => {
    const db = new DatabaseSync(':memory:')
    const steps = [...APPEND_ONLY_MIGRATIONS, 'ALTER TABLE captures ADD COLUMN speed TEXT']
    migrate(db, steps)
    migrate(db, steps)
    expect(version(db)).toBe(steps.length)
    expect(columns(db)).toContain('speed')
  })

  it('rolls a failed step back and keeps the version', () => {
    const db = new DatabaseSync(':memory:')
    migrate(db)
    expect(() => migrate(db, [...APPEND_ONLY_MIGRATIONS, 'ALTER TABLE captures ADD COLUMN a TEXT; ALTER TABLE nope ADD COLUMN b TEXT'])).toThrow()
    expect(version(db)).toBe(APPEND_ONLY_MIGRATIONS.length)
    expect(columns(db)).not.toContain('a')
  })
})
