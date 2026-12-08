const fs = require('node:fs')
const path = require('node:path')

// MIGRATIONS[v] takes a database at `PRAGMA user_version` v to v + 1. Append
// new steps; never edit a shipped one, installed databases have already run it.
// Step 0 is idempotent because databases created before versioning existed
// already hold its table at user_version 0.
const MIGRATIONS = [
  fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'),
]

function migrate(db, migrations = MIGRATIONS) {
  const { user_version: from } = db.prepare('PRAGMA user_version').get()
  for (let v = from; v < migrations.length; v++) {
    db.exec('BEGIN')
    try {
      db.exec(migrations[v])
      db.exec(`PRAGMA user_version = ${v + 1}`)
      db.exec('COMMIT')
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }
}

module.exports = { migrate, MIGRATIONS }
