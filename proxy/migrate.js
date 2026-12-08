const fs = require('node:fs')
const path = require('node:path')

const APPEND_ONLY_MIGRATIONS = [
  fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'),
]

function migrate(db, migrations = APPEND_ONLY_MIGRATIONS) {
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

module.exports = { migrate, APPEND_ONLY_MIGRATIONS }
