// Stage 4: the database, reading currencies, and the calculation using the database.
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app'
import { MONEY_FORMATS, CURRENCIES } from '../../src/money'
import { brokenD1, createFakeD1, type FakeD1 } from './fakeD1'

const app = createApp()
let d1: FakeD1
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const get = async (path: string, db: D1Database = d1.db): Promise<{ status: number; body: any; res: Response }> => {
  const res = await app.request(path, {}, { COMMIT_SHA: 'test', DB: db })
  return { status: res.status, body: await res.json(), res }
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const calc = async (body: unknown): Promise<{ status: number; body: any }> => {
  const res = await app.request(
    '/v1/calculate',
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
    { COMMIT_SHA: 'test', DB: d1.db },
  )
  return { status: res.status, body: await res.json() }
}

beforeEach(() => {
  d1 = createFakeD1()
})

describe('migrations', () => {
  it('seed the eight site currencies with the same formats as src/money.ts', async () => {
    const { body } = await get('/v1/currencies')
    expect(body.items.map((c: { code: string }) => c.code)).toEqual([...CURRENCIES].sort())
    for (const cur of body.items) {
      const f = MONEY_FORMATS[cur.code as keyof typeof MONEY_FORMATS]
      expect({ decimal: cur.decimalSeparator, group: cur.groupSeparator, decimals: cur.decimals }, cur.code).toEqual(f)
    }
  })

  it('make USD the only default currency', async () => {
    const { body } = await get('/v1/currencies')
    expect(body.items.filter((c: { isDefault: boolean }) => c.isDefault).map((c: { code: string }) => c.code)).toEqual(['USD'])
  })
})

describe('GET /v1/health with a database', () => {
  it('says db ok', async () => {
    const { status, body } = await get('/v1/health')
    expect(status).toBe(200)
    expect(body).toEqual({ status: 'ok', db: 'ok' })
  })

  it('answers 503 DB_UNAVAILABLE when the database fails', async () => {
    const { status, body } = await get('/v1/health', brokenD1())
    expect(status).toBe(503)
    expect(body.code).toBe('DB_UNAVAILABLE')
  })
})

describe('GET /v1/currencies', () => {
  it('lists 8 currencies with every field', async () => {
    const { status, body } = await get('/v1/currencies')
    expect(status).toBe(200)
    expect(body.total).toBe(8)
    expect(body.items).toHaveLength(8)
    expect(body.items.find((c: { code: string }) => c.code === 'HUF')).toEqual({
      code: 'HUF',
      name: 'Hungarian Forint',
      decimals: 0,
      decimalSeparator: ',',
      groupSeparator: ' ',
      enabled: true,
      isDefault: false,
    })
  })

  it('filters by enabled', async () => {
    d1.sqlite.exec("UPDATE currencies SET enabled = 0 WHERE code = 'CHF'")
    expect((await get('/v1/currencies?enabled=true')).body.total).toBe(7)
    const off = (await get('/v1/currencies?enabled=false')).body
    expect(off.items.map((c: { code: string }) => c.code)).toEqual(['CHF'])
  })

  it('refuses enabled=yes with 400 FIELD_TYPE', async () => {
    const { status, body } = await get('/v1/currencies?enabled=yes')
    expect(status).toBe(400)
    expect(body.code).toBe('FIELD_TYPE')
  })

  it('answers 503 DB_UNAVAILABLE when the database fails', async () => {
    expect((await get('/v1/currencies', brokenD1())).body.code).toBe('DB_UNAVAILABLE')
  })

  it('answers 503 DB_UNAVAILABLE when there is no database', async () => {
    const res = await app.request('/v1/currencies', {}, { COMMIT_SHA: 'test' })
    expect(res.status).toBe(503)
  })
})

describe('GET /v1/currencies/{code}', () => {
  it('returns one currency', async () => {
    const { status, body } = await get('/v1/currencies/EUR')
    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 'EUR', name: 'Euro', decimalSeparator: ',', groupSeparator: '.' })
  })

  it('404 CURRENCY_NOT_FOUND for a code that is not in the list', async () => {
    const { status, body } = await get('/v1/currencies/SEK')
    expect(status).toBe(404)
    expect(body.code).toBe('CURRENCY_NOT_FOUND')
  })

  it('400 CODE_FORMAT for a badly written code', async () => {
    const { status, body } = await get('/v1/currencies/usd')
    expect(status).toBe(400)
    expect(body.code).toBe('CODE_FORMAT')
  })

  it('405 for DELETE until currencies can be changed', async () => {
    const res = await app.request('/v1/currencies/USD', { method: 'DELETE' }, { COMMIT_SHA: 'test', DB: d1.db })
    expect(res.status).toBe(405)
    expect(res.headers.get('Allow')).toContain('GET')
  })
})

describe('POST /v1/calculate with the database', () => {
  it('gives the same answer as before', async () => {
    const { status, body } = await calc({ bill: 321, tipPercent: 10, people: 2, currency: 'USD' })
    expect(status).toBe(200)
    expect(body.formatted.total).toBe('353.10')
  })

  it('uses a currency added to the database, with its format', async () => {
    d1.sqlite.exec("INSERT INTO currencies (code, name, decimals, decimal_separator, group_separator) VALUES ('SEK', 'Swedish Krona', 2, ',', ' ')")
    const { status, body } = await calc({ bill: 1000, tipPercent: 10, people: 1, currency: 'SEK' })
    expect(status).toBe(200)
    expect(body.formatted.total).toBe('1 100,00')
  })

  it('422 CURRENCY_DISABLED for a switched-off currency', async () => {
    d1.sqlite.exec("UPDATE currencies SET enabled = 0 WHERE code = 'CHF'")
    const { status, body } = await calc({ bill: 10, tipPercent: 10, people: 1, currency: 'CHF' })
    expect(status).toBe(422)
    expect(body.code).toBe('CURRENCY_DISABLED')
  })

  it('422 CURRENCY_UNKNOWN for a currency not in the database', async () => {
    const { body } = await calc({ bill: 10, tipPercent: 10, people: 1, currency: 'SEK' })
    expect(body.code).toBe('CURRENCY_UNKNOWN')
  })
})
