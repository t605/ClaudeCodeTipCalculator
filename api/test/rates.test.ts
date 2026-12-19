// Stage 8: GET /v1/rates and the 1-hour rate cache. Matches Postman folder 5.7 Rates; Frankfurter is replaced by a stub.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app'
import { clearRateCache, fetchRates, RATE_CACHE_SECONDS } from '../src/lib/frankfurter'
import { createFakeD1, type FakeD1 } from './fakeD1'

const app = createApp()
const FRANKFURTER = 'https://rates.example/v2'
let d1: FakeD1
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const get = async (path: string, withDb = true): Promise<{ status: number; body: any; res: Response }> => {
  const res = await app.request(path, {}, { COMMIT_SHA: 'test', FRANKFURTER_URL: FRANKFURTER, ...(withDb ? { DB: d1.db } : {}) })
  return { status: res.status, body: await res.json(), res }
}

const RATES: Record<string, number> = { CHF: 0.8, CZK: 21.5, EUR: 0.93, GBP: 0.79, HUF: 365, ILS: 3.33, PLN: 3.9, SEK: 10.4, USD: 1.07 }
/** Answers like Frankfurter v2: one row per asked quote, EUR with a later date. */
function frankfurterStub() {
  return vi.fn(async (input: string) => {
    const url = new URL(input)
    const base = url.searchParams.get('base')
    const quotes = (url.searchParams.get('quotes') ?? '').split(',')
    return Response.json(quotes.map((quote) => ({ date: quote === 'EUR' ? '2026-12-20' : '2026-12-19', base, quote, rate: RATES[quote] })))
  })
}

beforeEach(() => {
  d1 = createFakeD1()
  clearRateCache()
})
afterEach(() => vi.unstubAllGlobals())

describe('GET /v1/rates', () => {
  it('gives the asked rates, sorted by code, each with its own date', async () => {
    const fetchMock = frankfurterStub()
    vi.stubGlobal('fetch', fetchMock)
    const { status, body, res } = await get('/v1/rates?base=USD&quotes=ILS,EUR')
    expect(status).toBe(200)
    expect(body).toEqual({
      base: 'USD',
      rates: [
        { quote: 'EUR', rate: 0.93, date: '2026-12-20' },
        { quote: 'ILS', rate: 3.33, date: '2026-12-19' },
      ],
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith(`${FRANKFURTER}/rates?base=USD&quotes=EUR,ILS`, expect.anything())
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=3600')
    expect(res.headers.get('X-Cache')).toBe('MISS')
  })

  it('without quotes gives every switched-on currency except the base', async () => {
    vi.stubGlobal('fetch', frankfurterStub())
    await d1.db.prepare("UPDATE currencies SET enabled = 0 WHERE code = 'HUF'").run()
    const { body } = await get('/v1/rates?base=USD')
    expect(body.rates.map((r: { quote: string }) => r.quote)).toEqual(['CHF', 'CZK', 'EUR', 'GBP', 'ILS', 'PLN'])
  })

  it('without a database uses the site\'s eight currencies', async () => {
    vi.stubGlobal('fetch', frankfurterStub())
    const { status, body } = await get('/v1/rates?base=EUR', false)
    expect(status).toBe(200)
    expect(body.rates.map((r: { quote: string }) => r.quote)).toEqual(['CHF', 'CZK', 'GBP', 'HUF', 'ILS', 'PLN', 'USD'])
  })

  it('repeated codes are asked once', async () => {
    vi.stubGlobal('fetch', frankfurterStub())
    const { body } = await get('/v1/rates?base=USD&quotes=ILS,ILS')
    expect(body.rates).toHaveLength(1)
  })

  it('the base in quotes has rate 1', async () => {
    vi.stubGlobal('fetch', frankfurterStub())
    const { body } = await get('/v1/rates?base=USD&quotes=USD,ILS')
    expect(body.rates.find((r: { quote: string }) => r.quote === 'USD').rate).toBe(1)
  })

  it('a currency added through the API gets rates too', async () => {
    vi.stubGlobal('fetch', frankfurterStub())
    await d1.db
      .prepare("INSERT INTO currencies (code, name, decimals, decimal_separator, group_separator, enabled, is_default) VALUES ('SEK', 'Swedish Krona', 2, ',', ' ', 1, 0)")
      .run()
    const { status, body } = await get('/v1/rates?base=USD&quotes=SEK')
    expect(status).toBe(200)
    expect(body.rates[0]).toMatchObject({ quote: 'SEK', rate: 10.4 })
  })
})

describe('GET /v1/rates: the 1-hour cache', () => {
  it('the second call within the hour does not ask Frankfurter', async () => {
    const fetchMock = frankfurterStub()
    vi.stubGlobal('fetch', fetchMock)
    await get('/v1/rates?base=USD&quotes=ILS,EUR')
    const { body, res } = await get('/v1/rates?base=USD&quotes=EUR,ILS')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(res.headers.get('X-Cache')).toBe('HIT')
    expect(body.rates).toHaveLength(2)
  })

  it('only the rates not in the cache are asked for', async () => {
    const fetchMock = frankfurterStub()
    vi.stubGlobal('fetch', fetchMock)
    await get('/v1/rates?base=USD&quotes=ILS')
    const { res } = await get('/v1/rates?base=USD&quotes=EUR,ILS')
    expect(fetchMock).toHaveBeenLastCalledWith(`${FRANKFURTER}/rates?base=USD&quotes=EUR`, expect.anything())
    expect(res.headers.get('X-Cache')).toBe('MISS')
  })

  it('after an hour the rate is asked for again', async () => {
    const fetchMock = frankfurterStub()
    vi.stubGlobal('fetch', fetchMock)
    const start = Date.now()
    await fetchRates('USD', ['ILS'], FRANKFURTER, start)
    await fetchRates('USD', ['ILS'], FRANKFURTER, start + RATE_CACHE_SECONDS * 1000 - 1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await fetchRates('USD', ['ILS'], FRANKFURTER, start + RATE_CACHE_SECONDS * 1000)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('the calculation\'s convertTo uses the same cache', async () => {
    const fetchMock = frankfurterStub()
    vi.stubGlobal('fetch', fetchMock)
    await get('/v1/rates?base=USD&quotes=ILS')
    const res = await app.request(
      '/v1/calculate',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bill: 321, tipPercent: 10, people: 2, currency: 'USD', convertTo: 'ILS' }) },
      { COMMIT_SHA: 'test', FRANKFURTER_URL: FRANKFURTER, DB: d1.db },
    )
    expect(res.status).toBe(200)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('a failed answer is not kept', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('down', { status: 500 })))
    expect((await get('/v1/rates?base=USD&quotes=ILS')).status).toBe(503)
    vi.stubGlobal('fetch', frankfurterStub())
    expect((await get('/v1/rates?base=USD&quotes=ILS')).status).toBe(200)
  })
})

describe('GET /v1/rates: refused requests', () => {
  const cases: Array<[string, string, number, string, string]> = [
    ['no base', '/v1/rates?quotes=ILS', 400, 'FIELD_REQUIRED', 'base'],
    ['lower-case base', '/v1/rates?base=usd', 400, 'CODE_FORMAT', 'base'],
    ['bad quotes', '/v1/rates?base=USD&quotes=ILS,eur', 400, 'CODE_FORMAT', 'quotes'],
    ['empty quotes', '/v1/rates?base=USD&quotes=', 400, 'CODE_FORMAT', 'quotes'],
    ['unknown parameter', '/v1/rates?base=USD&amount=10', 400, 'FIELD_NOT_ALLOWED', 'amount'],
    ['base not in the list', '/v1/rates?base=SEK', 422, 'CURRENCY_UNKNOWN', 'base'],
    ['quote not in the list', '/v1/rates?base=USD&quotes=XYZ', 422, 'CURRENCY_UNKNOWN', 'quotes'],
  ]
  for (const [name, path, status, code, field] of cases) {
    it(`${name}: ${status} ${code}`, async () => {
      const fetchMock = vi.fn()
      vi.stubGlobal('fetch', fetchMock)
      const res = await get(path)
      expect(res.status).toBe(status)
      expect(res.body.code).toBe(code)
      expect(res.body.errors.map((e: { field: string }) => e.field)).toContain(field)
      expect(fetchMock).not.toHaveBeenCalled()
    })
  }

  it('a switched-off currency: 422 CURRENCY_DISABLED', async () => {
    await d1.db.prepare("UPDATE currencies SET enabled = 0 WHERE code = 'HUF'").run()
    const { status, body } = await get('/v1/rates?base=USD&quotes=HUF')
    expect(status).toBe(422)
    expect(body.code).toBe('CURRENCY_DISABLED')
  })

  it('Frankfurter down: 503 UPSTREAM_UNAVAILABLE', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('network') }))
    const { status, body } = await get('/v1/rates?base=USD&quotes=ILS')
    expect(status).toBe(503)
    expect(body.code).toBe('UPSTREAM_UNAVAILABLE')
  })

  it('Frankfurter without one of the rates: 503', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json([{ date: '2026-12-19', base: 'USD', quote: 'ILS', rate: 3.33 }])))
    expect((await get('/v1/rates?base=USD&quotes=ILS,EUR')).status).toBe(503)
  })

  it('POST is not allowed: 405', async () => {
    const res = await app.request('/v1/rates', { method: 'POST' }, { COMMIT_SHA: 'test' })
    expect(res.status).toBe(405)
    expect(res.headers.get('Allow')).toContain('GET')
  })
})
