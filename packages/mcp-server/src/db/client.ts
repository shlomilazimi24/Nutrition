import Database from 'better-sqlite3'
import { readFileSync } from 'fs'
import { join } from 'path'

const DB_PATH = process.env.DB_PATH ?? join(process.cwd(), 'data', 'nutrition.db')

let db: Database.Database

export function getDb(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH)
    db.pragma('journal_mode = WAL')
    db.pragma('foreign_keys = ON')
    runMigrations(db)
  }
  return db
}

function runMigrations(database: Database.Database): void {
  const migration = readFileSync(
    join(__dirname, 'migrations', '001_init.sql'),
    'utf-8'
  )
  database.exec(migration)
}
