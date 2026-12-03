import Database from 'better-sqlite3'
import { mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

export function openDatabase(dataDir: string) {
  mkdirSync(dataDir, { recursive: true })
  const database = new Database(join(dataDir, 'radar.sqlite'), { timeout: 5000 })

  try {
    database.pragma('foreign_keys = ON')
    database.pragma('journal_mode = WAL')
    database.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY) STRICT')

    const dir = resolve('migrations')
    const files = readdirSync(dir).filter((name) => name.endsWith('.sql')).sort()
    const isApplied = database.prepare('SELECT 1 FROM schema_migrations WHERE name = ?')
    const record = database.prepare('INSERT INTO schema_migrations (name) VALUES (?)')

    database.transaction(() => {
      for (const file of files) {
        if (isApplied.get(file)) continue
        database.exec(readFileSync(join(dir, file), 'utf8'))
        record.run(file)
      }
    }).immediate()

    return database
  } catch (error) {
    database.close()
    throw error
  }
}
