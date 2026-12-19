// Stage 3: POST /v1/calculate. Same numbers as the site's own tests and as Postman folder 5.4.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app'
import { clearRateCache } from '../src/lib/frankfurter'

const app = createApp()
const env = { COMMIT_SHA: 'test', FRANKFURTER_URL: 'https://rates.example/v2' }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const post = async (body: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: any; res: Response }> => {
  const res = await app.request(
    '/v1/calculate',
    { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) },
    env,
  )
  return { status: res.status, body: await res.json(), res }
}

const ok = { bill: 321, tipPercent: 10, people: 2, currency: 'USD' }

beforeEach(() => clearRateCache())
afterEach(() => vi.unstubAllGlobals())

describe('POST /v1/calculate: right answers', () => {
  it('321 USD, 10%, 2 people gives the same amounts as the site', async () => {
    const { status, body } = await post(ok)
    expect(status).toBe(200)
    expect(body).toMatchObject({ bill: 321, tipPercent: 10, people: 2, currency: 'USD' })
    expect(body.tipAmount).toBeCloseTo(32.1, 6)
    expect(body.total).toBeCloseTo(353.1, 6)
    expect(body.tipPerPerson).toBeCloseTo(16.05, 6)
    expect(body.totalPerPerson).toBeCloseTo(176.55, 6)
    expect(body.formatted).toEqual({ tipAmount: '32.10', total: '353.10', tipPerPerson: '16.05', totalPerPerson: '176.55' })
    expect(body).not.toHaveProperty('converted')
  })

  it('HUF is written without decimals and with spaces', async () => {
    const { status, body } = await post({ bill: 10000, tipPercent: 15, people: 1, currency: 'HUF' })
    expect(status).toBe(200)
    expect(body.total).toBe(11500)
    expect(body.formatted.total).toBe('11 500')
  })

  it('EUR uses comma for cents and dot for thousands', async () => {
    const { body } = await post({ bill: 1200, tipPercent: 5, people: 1, currency: 'EUR' })
    expect(body.formatted.total).toBe('1.260,00')
  })

  it('tip 0 and tip 100 are allowed', async () => {
    expect((await post({ ...ok, tipPercent: 0 })).body.tipAmount).toBe(0)
    expect((await post({ ...ok, tipPercent: 100 })).body.total).toBeCloseTo(642, 6)
  })

  it('people 1 and 5 are allowed', async () => {
    expect((await post({ ...ok, people: 1 })).status).toBe(200)
    expect((await post({ ...ok, people: 5 })).body.totalPerPerson).toBeCloseTo(70.62, 6)
  })

  it('amounts are rounded to cents', async () => {
    const { body } = await post({ bill: 100, tipPercent: 10, people: 3, currency: 'USD' })
    expect(body.totalPerPerson).toBe(36.67)
    expect(body.formatted.totalPerPerson).toBe('36.67')
  })
})

describe('POST /v1/calculate: convertTo', () => {
  it('converts with today\'s Frankfurter rate', async () => {
    const fetchMock = vi.fn(async () => Response.json([{ date: '2026-12-18', base: 'USD', quote: 'ILS', rate: 3.2 }]))
    vi.stubGlobal('fetch', fetchMock)
    const { status, body } = await post({ ...ok, convertTo: 'ILS' })
    expect(status).toBe(200)
    expect(fetchMock).toHaveBeenCalledWith('https://rates.example/v2/rates?base=USD&quotes=ILS', expect.anything())
    expect(body.converted).toMatchObject({ currency: 'ILS', rate: 3.2, rateDate: '2026-12-18' })
    expect(body.converted.total).toBeCloseTo(353.1 * 3.2, 2)
    expect(body.converted.formatted.total).toBe('1,129.92')
  })

  it('the same currency needs no rate', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const { body } = await post({ ...ok, convertTo: 'USD' })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(body.converted.rate).toBe(1)
  })

  it('503 UPSTREAM_UNAVAILABLE when Frankfurter fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('down', { status: 500 })))
    const { status, body } = await post({ ...ok, convertTo: 'ILS' })
    expect(status).toBe(503)
    expect(body.code).toBe('UPSTREAM_UNAVAILABLE')
  })

  it('503 when Frankfurter cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('network') }))
    expect((await post({ ...ok, convertTo: 'ILS' })).status).toBe(503)
  })
})

describe('POST /v1/calculate: refused requests', () => {
  const cases: Array<[string, unknown, number, string, string]> = [
    ['tip 101%', { ...ok, tipPercent: 101 }, 422, 'TIP_OUT_OF_RANGE', 'tipPercent'],
    ['negative tip', { ...ok, tipPercent: -1 }, 422, 'TIP_OUT_OF_RANGE', 'tipPercent'],
    ['6 people', { ...ok, people: 6 }, 422, 'PEOPLE_OUT_OF_RANGE', 'people'],
    ['0 people', { ...ok, people: 0 }, 422, 'PEOPLE_OUT_OF_RANGE', 'people'],
    ['bill 0', { ...ok, bill: 0 }, 422, 'BILL_NOT_POSITIVE', 'bill'],
    ['negative bill', { ...ok, bill: -5 }, 422, 'BILL_NOT_POSITIVE', 'bill'],
    ['people as text', { ...ok, people: 'two' }, 400, 'FIELD_TYPE', 'people'],
    ['people 2.5', { ...ok, people: 2.5 }, 400, 'FIELD_TYPE', 'people'],
    ['bill as text', { ...ok, bill: '100' }, 400, 'FIELD_TYPE', 'bill'],
    ['missing bill', { tipPercent: 10, people: 2, currency: 'USD' }, 400, 'FIELD_REQUIRED', 'bill'],
    ['missing currency', { bill: 1, tipPercent: 10, people: 2 }, 400, 'FIELD_REQUIRED', 'currency'],
    ['lowercase currency', { ...ok, currency: 'usd' }, 400, 'CODE_FORMAT', 'currency'],
    ['unknown currency', { ...ok, currency: 'XYZ' }, 422, 'CURRENCY_UNKNOWN', 'currency'],
    ['unknown convertTo', { ...ok, convertTo: 'QQQ' }, 422, 'CURRENCY_UNKNOWN', 'convertTo'],
    ['own total', { ...ok, total: 1 }, 400, 'FIELD_NOT_ALLOWED', 'total'],
  ]

  it.each(cases)('%s', async (_name, input, status, code, field) => {
    const res = await post(input)
    expect(res.status).toBe(status)
    expect(res.res.headers.get('Content-Type')).toContain('application/problem+json')
    expect(res.body.code).toBe(code)
    expect(res.body.errors[0].field).toBe(field)
  })

  it('a reading problem (400) is reported before a rule problem (422)', async () => {
    const { status, body } = await post({ bill: 100, tipPercent: 500, people: 'two', currency: 'USD' })
    expect(status).toBe(400)
    expect(body.code).toBe('FIELD_TYPE')
  })

  it('lists every field that is wrong', async () => {
    const { body } = await post({ bill: 0, tipPercent: 500, people: 9, currency: 'USD' })
    expect(body.errors.map((e: { field: string }) => e.field)).toEqual(['bill', 'tipPercent', 'people'])
  })

  it('broken JSON gives 400 INVALID_JSON', async () => {
    const { status, body } = await post('{bill: 1')
    expect(status).toBe(400)
    expect(body.code).toBe('INVALID_JSON')
  })

  it('without Content-Type: application/json gives 415', async () => {
    const res = await app.request('/v1/calculate', { method: 'POST', body: JSON.stringify(ok) }, env)
    expect(res.status).toBe(415)
  })

  it('GET on /v1/calculate gives 405 with Allow: POST', async () => {
    const res = await app.request('/v1/calculate', {}, env)
    expect(res.status).toBe(405)
    expect(res.headers.get('Allow')).toContain('POST')
  })
})
