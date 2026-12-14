import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const defaultMigrationsDirectory = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'migrations',
)

export const runMigrations = (db, migrationsDirectory = defaultMigrationsDirectory) => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    )
  `)

  const applied = new Set(
    db.prepare('SELECT version FROM schema_migrations').all().map((row) => row.version),
  )
  const files = fs.readdirSync(migrationsDirectory)
    .filter((filename) => /^\d+_[a-z0-9_-]+\.sql$/i.test(filename))
    .sort()

  for (const filename of files) {
    if (applied.has(filename)) continue

    const sql = fs.readFileSync(path.join(migrationsDirectory, filename), 'utf8')
    const applyMigration = db.transaction(() => {
      db.exec(sql)
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        filename,
        new Date().toISOString(),
      )
    })
    applyMigration()
  }
}
