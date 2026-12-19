// Stage 9: putting the test data back to the start. Matches Postman folder 5.8 Clean up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app'
import { scheduled } from '../src/index'
import { SEED_CURRENCIES } from '../src/lib/reset'
import { brokenD1, createFakeD1, type FakeD1 } from './fakeD1'

const app = createApp()
let d1: FakeD1
const secrets = {
  ADMIN_PASSWORD: ['admin', 'test', 'pw'].join('-'),
  DEMO_PASSWORD: ['demo', 'test', 'pw'].join('-'),
  TOKEN_SECRET: 'x'.repeat(48),
}
const env = (db: D1Database = d1.db) => ({ COMMIT_SHA: 'test', DB: db, ...secrets })
let admin = ''
let demo = ''

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Res = { status: number; body: any; res: Response }
async function call(method: string, path: string, body?: unknown, token: string | null = admin, db?: D1Database): Promise<Res> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }, env(db))
  const text = await res.text()
  return { status: res.status, body: text ? JSON.parse(text) : null, res }
}

const count = (table: string) => Number((d1.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n)

/** Changes everything a test run can change: a new currency, a changed one, a switched-off one, bills. */
async function messUp() {
  d1.sqlite.exec("INSERT INTO currencies (code, name, decimals, decimal_separator, group_separator, enabled, is_default) VALUES ('SEK', 'Swedish Krona', 2, ',', ' ', 1, 0)")
  d1.sqlite.exec("UPDATE currencies SET name = 'Changed', decimals = 3 WHERE code = 'EUR'")
  d1.sqlite.exec("UPDATE currencies SET enabled = 0 WHERE code = 'HUF'")
  d1.sqlite.exec("DELETE FROM currencies WHERE code = 'CHF'")
  for (const token of [admin, demo]) {
    expect((await call('POST', '/v1/bills', { bill: 50, tipPercent: 10, people: 2, currency: 'SEK' }, token)).status).toBe(201)
  }
}

beforeEach(async () => {
  d1 = createFakeD1()
  admin = (await call('POST', '/v1/auth/token', { username: 'admin', password: secrets.ADMIN_PASSWORD }, null)).body.token
  demo = (await call('POST', '/v1/auth/token', { username: 'demo', password: secrets.DEMO_PASSWORD }, null)).body.token
})

describe('the seed', () => {
  it('SEED_CURRENCIES are exactly the rows of migration 0002_seed.sql', async () => {
    const { body } = await call('GET', '/v1/currencies', undefined, null)
    const fromMigration = body.items.map((c: Record<string, unknown>) => ({ ...c }))
    const fromCode = SEED_CURRENCIES.map((c) => ({ ...c, enabled: true })).sort((a, b) => a.code.localeCompare(b.code))
    expect(fromMigration).toEqual(fromCode)
  })
})

describe('POST /v1/admin/reset (Postman 5.8)', () => {
  it('admin: back to 8 currencies, as in the migration, and 0 bills', async () => {
    const before = (await call('GET', '/v1/currencies', undefined, null)).body
    await messUp()
    expect(count('bills')).toBe(2)

    const { status, body } = await call('POST', '/v1/admin/reset')
    expect(status).toBe(200)
    expect(body).toMatchObject({ currencies: 8, bills: 0 })
    expect(body.resetAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    expect((await call('GET', '/v1/currencies', undefined, null)).body).toEqual(before)
    expect(count('bills')).toBe(0)
  })

  it('works twice in a row', async () => {
    await call('POST', '/v1/admin/reset')
    const { body } = await call('POST', '/v1/admin/reset')
    expect(body).toMatchObject({ currencies: 8, bills: 0 })
  })

  it('demo user: 403 FORBIDDEN_ROLE and nothing changes', async () => {
    await messUp()
    const { status, body } = await call('POST', '/v1/admin/reset', undefined, demo)
    expect(status).toBe(403)
    expect(body.code).toBe('FORBIDDEN_ROLE')
    expect(count('bills')).toBe(2)
  })

  it('no token: 401 TOKEN_MISSING', async () => {
    const { status, body } = await call('POST', '/v1/admin/reset', undefined, null)
    expect(status).toBe(401)
    expect(body.code).toBe('TOKEN_MISSING')
  })

  it('GET is not allowed: 405', async () => {
    const { status, res } = await call('GET', '/v1/admin/reset')
    expect(status).toBe(405)
    expect(res.headers.get('Allow')).toContain('POST')
  })

  it('database down: 503 DB_UNAVAILABLE', async () => {
    const { status, body } = await call('POST', '/v1/admin/reset', undefined, admin, brokenD1())
    expect(status).toBe(503)
    expect(body.code).toBe('DB_UNAVAILABLE')
  })

  it('a failure halfway leaves the data as it was', async () => {
    await messUp()
    // A broken insert in the middle of the batch: the transaction is rolled back.
    const db = d1.db as unknown as { batch: (s: unknown[]) => Promise<unknown>; prepare: (sql: string) => unknown }
    const realBatch = db.batch
    db.batch = (statements) => realBatch([...statements.slice(0, 3), db.prepare('INSERT INTO nowhere VALUES (1)')])
    expect((await call('POST', '/v1/admin/reset')).status).toBe(503)
    expect(count('bills')).toBe(2)
    expect(count('currencies')).toBe(8)
  })
})

describe('the nightly Cron Trigger', () => {
  it('puts the data back to the start', async () => {
    await messUp()
    const waits: Promise<unknown>[] = []
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    await scheduled({} as ScheduledController, env() as never, { waitUntil: (p: Promise<unknown>) => waits.push(p) } as unknown as ExecutionContext)
    await Promise.all(waits)
    expect(count('bills')).toBe(0)
    expect(count('currencies')).toBe(8)
    expect(log).toHaveBeenCalledWith('Nightly reset done', expect.objectContaining({ currencies: 8, bills: 0 }))
    log.mockRestore()
  })

  it('does nothing without a database', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const waitUntil = vi.fn()
    await scheduled({} as ScheduledController, { COMMIT_SHA: 'test' }, { waitUntil } as unknown as ExecutionContext)
    expect(waitUntil).not.toHaveBeenCalled()
    warn.mockRestore()
  })
})
