// A small stand-in for Cloudflare D1 on Node's built-in SQLite, so tests run the real SQL and
// the real migrations without Cloudflare. Only the parts of D1 the API uses are here.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

type Value = string | number | null

class FakeStatement {
  constructor(
    private readonly db: DatabaseSync,
    private readonly sql: string,
    private readonly params: Value[] = [],
  ) {}

  bind(...params: Value[]) {
    return new FakeStatement(this.db, this.sql, params)
  }

  async first<T>(column?: string): Promise<T | null> {
    const row = this.db.prepare(this.sql).get(...this.params) as Record<string, unknown> | undefined
    if (!row) return null
    return (column ? row[column] : { ...row }) as T
  }

  async all<T>(): Promise<{ results: T[]; success: true }> {
    const rows = this.db.prepare(this.sql).all(...this.params) as T[]
    return { results: rows.map((r) => ({ ...r })), success: true }
  }

  async run(): Promise<{ success: true; meta: { changes: number } }> {
    const info = this.db.prepare(this.sql).run(...this.params)
    return { success: true, meta: { changes: Number(info.changes) } }
  }

  runNow(): void {
    this.db.prepare(this.sql).run(...this.params)
  }
}

export interface FakeD1 {
  db: D1Database
  sqlite: DatabaseSync
}

/** A fresh in-memory database with every migration from api/migrations applied. */
export function createFakeD1(): FakeD1 {
  const sqlite = new DatabaseSync(':memory:')
  const dir = join(import.meta.dirname, '..', 'migrations')
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync(join(dir, file), 'utf8'))
  }
  const db = {
    prepare: (sql: string) => new FakeStatement(sqlite, sql),
    // Like D1: all statements in one transaction, so a failure leaves nothing half done.
    batch: async (statements: FakeStatement[]) => {
      sqlite.exec('BEGIN')
      try {
        for (const st of statements) st.runNow()
        sqlite.exec('COMMIT')
      } catch (err) {
        sqlite.exec('ROLLBACK')
        throw err
      }
      return statements.map(() => ({ success: true }))
    },
  }
  return { db: db as unknown as D1Database, sqlite }
}

/** A database whose every query fails, to test 503 DB_UNAVAILABLE. */
export function brokenD1(): D1Database {
  const fail = () => {
    throw new Error('D1 is down')
  }
  const statement = { bind: () => statement, first: fail, all: fail, run: fail }
  return { prepare: () => statement, batch: fail } as unknown as D1Database
}
