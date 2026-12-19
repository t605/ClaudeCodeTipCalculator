// Stage 6: adding, replacing, changing and deleting currencies. Matches Postman folders 5.2 and 5.3.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app'
import { createFakeD1, type FakeD1 } from './fakeD1'

const app = createApp()
let d1: FakeD1
const secrets = {
  ADMIN_PASSWORD: ['admin', 'test', 'pw'].join('-'),
  DEMO_PASSWORD: ['demo', 'test', 'pw'].join('-'),
  TOKEN_SECRET: 'x'.repeat(48),
}
const env = () => ({ COMMIT_SHA: 'test', FRANKFURTER_URL: 'https://rates.example/v2', DB: d1.db, ...secrets })
let adminToken = ''
let demoToken = ''

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Res = { status: number; body: any; res: Response }
async function call(method: string, path: string, body?: unknown, token: string | null = adminToken): Promise<Res> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }, env())
  const text = await res.text()
  return { status: res.status, body: text ? JSON.parse(text) : null, res }
}

/** Frankfurter stand-in: knows SEK and NOK, not XYZ. */
function frankfurter(status = 200) {
  const mock = vi.fn(async (url: string) => {
    if (status !== 200) return new Response('down', { status })
    if (url.endsWith('/currency/sek')) return Response.json({ iso_code: 'SEK', name: 'Swedish Krona' })
    if (url.endsWith('/currency/nok')) return Response.json({ iso_code: 'NOK', name: 'Norwegian Krone' })
    return Response.json({ status: 404, message: 'not found' }, { status: 404 })
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

const sek = { code: 'SEK', decimals: 2, decimalSeparator: ',', groupSeparator: ' ' }

beforeEach(async () => {
  d1 = createFakeD1()
  adminToken = (await call('POST', '/v1/auth/token', { username: 'admin', password: secrets.ADMIN_PASSWORD }, null)).body.token
  demoToken = (await call('POST', '/v1/auth/token', { username: 'demo', password: secrets.DEMO_PASSWORD }, null)).body.token
})
afterEach(() => vi.unstubAllGlobals())

describe('the full life of one currency (Postman 5.2)', () => {
  it('POST, GET, PUT, PATCH, DELETE, then 404', async () => {
    const mock = frankfurter()

    const created = await call('POST', '/v1/currencies', sek)
    expect(created.status).toBe(201)
    expect(created.res.headers.get('Location')).toBe('/v1/currencies/SEK')
    expect(created.body).toMatchObject({ code: 'SEK', name: 'Swedish Krona', enabled: true, isDefault: false })
    expect(mock).toHaveBeenCalledWith('https://rates.example/v2/currency/sek', expect.anything())

    const read = await call('GET', '/v1/currencies/SEK', undefined, null)
    expect(read.status).toBe(200)
    expect(read.body).toMatchObject({ decimalSeparator: ',', groupSeparator: ' ' })

    const put = await call('PUT', '/v1/currencies/SEK', { name: 'Swedish krona', decimals: 2, decimalSeparator: '.', groupSeparator: ',', enabled: true })
    expect(put.status).toBe(200)
    expect(put.body).toMatchObject({ name: 'Swedish krona', decimalSeparator: '.', groupSeparator: ',' })

    const patch = await call('PATCH', '/v1/currencies/SEK', { enabled: false })
    expect(patch.status).toBe(200)
    expect(patch.body).toMatchObject({ enabled: false, name: 'Swedish krona' })

    const del = await call('DELETE', '/v1/currencies/SEK')
    expect(del.status).toBe(204)
    expect(del.body).toBeNull()

    const gone = await call('GET', '/v1/currencies/SEK', undefined, null)
    expect(gone.status).toBe(404)
    expect(gone.body.code).toBe('CURRENCY_NOT_FOUND')
  })

  it('a name sent with POST is kept', async () => {
    frankfurter()
    expect((await call('POST', '/v1/currencies', { ...sek, name: 'Krona' })).body.name).toBe('Krona')
  })

  it('a new currency can be used in a calculation at once', async () => {
    frankfurter()
    await call('POST', '/v1/currencies', sek)
    const calc = await call('POST', '/v1/calculate', { bill: 1000, tipPercent: 10, people: 1, currency: 'SEK' }, null)
    expect(calc.body.formatted.total).toBe('1 100,00')
  })
})

describe('refused currency changes (Postman 5.3)', () => {
  it('XYZ that Frankfurter does not know: 422 CURRENCY_UNKNOWN on field code', async () => {
    frankfurter()
    const { status, body } = await call('POST', '/v1/currencies', { ...sek, code: 'XYZ' })
    expect(status).toBe(422)
    expect(body.code).toBe('CURRENCY_UNKNOWN')
    expect(body.errors[0].field).toBe('code')
  })

  it('USD again: 409 CURRENCY_EXISTS without asking Frankfurter', async () => {
    const mock = frankfurter()
    const { status, body } = await call('POST', '/v1/currencies', { ...sek, code: 'USD' })
    expect(status).toBe(409)
    expect(body.code).toBe('CURRENCY_EXISTS')
    expect(mock).not.toHaveBeenCalled()
  })

  it('lowercase usd: 400 CODE_FORMAT', async () => {
    expect((await call('POST', '/v1/currencies', { ...sek, code: 'usd' })).body.code).toBe('CODE_FORMAT')
  })

  it('no token: 401 TOKEN_MISSING', async () => {
    expect((await call('POST', '/v1/currencies', sek, null)).body.code).toBe('TOKEN_MISSING')
  })

  it('made-up token: 401 TOKEN_INVALID', async () => {
    expect((await call('POST', '/v1/currencies', sek, ['made', 'up', 'value'].join('-'))).body.code).toBe('TOKEN_INVALID')
  })

  it('demo user: 403 FORBIDDEN_ROLE for POST, PUT, PATCH and DELETE', async () => {
    expect((await call('POST', '/v1/currencies', sek, demoToken)).status).toBe(403)
    expect((await call('PUT', '/v1/currencies/EUR', {}, demoToken)).status).toBe(403)
    expect((await call('PATCH', '/v1/currencies/EUR', { enabled: false }, demoToken)).body.code).toBe('FORBIDDEN_ROLE')
    expect((await call('DELETE', '/v1/currencies/EUR', undefined, demoToken)).status).toBe(403)
  })

  it('deleting the default USD: 409 CURRENCY_IS_DEFAULT', async () => {
    const { status, body } = await call('DELETE', '/v1/currencies/USD')
    expect(status).toBe(409)
    expect(body.code).toBe('CURRENCY_IS_DEFAULT')
  })

  it('switching off the default USD: 409 CURRENCY_IS_DEFAULT', async () => {
    expect((await call('PATCH', '/v1/currencies/USD', { enabled: false })).body.code).toBe('CURRENCY_IS_DEFAULT')
  })

  it('QQQ that is not in the list: 404 CURRENCY_NOT_FOUND for PATCH, PUT and DELETE', async () => {
    expect((await call('PATCH', '/v1/currencies/QQQ', { enabled: false })).body.code).toBe('CURRENCY_NOT_FOUND')
    expect((await call('PUT', '/v1/currencies/QQQ', { name: 'Q', decimals: 2, decimalSeparator: '.', groupSeparator: ',', enabled: true })).status).toBe(404)
    expect((await call('DELETE', '/v1/currencies/QQQ')).status).toBe(404)
  })

  it('DELETE on the whole list: 405 with Allow GET, POST', async () => {
    const { status, res } = await call('DELETE', '/v1/currencies')
    expect(status).toBe(405)
    expect(res.headers.get('Allow')).toContain('GET')
    expect(res.headers.get('Allow')).toContain('POST')
  })

  it('PUT without every field: 400 FIELD_REQUIRED', async () => {
    const { status, body } = await call('PUT', '/v1/currencies/EUR', { name: 'Euro' })
    expect(status).toBe(400)
    expect(body.code).toBe('FIELD_REQUIRED')
  })

  it('PATCH with an empty body: 400 FIELD_REQUIRED', async () => {
    expect((await call('PATCH', '/v1/currencies/EUR', {})).body.code).toBe('FIELD_REQUIRED')
  })

  it('code in a PUT body: 400 FIELD_NOT_ALLOWED (the code never changes)', async () => {
    const { body } = await call('PUT', '/v1/currencies/EUR', { code: 'EUX', name: 'Euro', decimals: 2, decimalSeparator: ',', groupSeparator: '.', enabled: true })
    expect(body.code).toBe('FIELD_NOT_ALLOWED')
  })

  it('same decimal and group separator: 400 FIELD_TYPE', async () => {
    expect((await call('PATCH', '/v1/currencies/EUR', { groupSeparator: ',' })).body.code).toBe('FIELD_TYPE')
  })

  it('decimals 5: 400 FIELD_TYPE', async () => {
    expect((await call('PATCH', '/v1/currencies/EUR', { decimals: 5 })).body.code).toBe('FIELD_TYPE')
  })

  it('enabled as text: 400 FIELD_TYPE', async () => {
    expect((await call('PATCH', '/v1/currencies/EUR', { enabled: 'no' })).body.code).toBe('FIELD_TYPE')
  })

  it('more than 15 currencies: 422 LIMIT_REACHED', async () => {
    frankfurter()
    for (const code of ['AAA', 'BBB', 'CCC', 'DDD', 'EEE', 'FFF', 'GGG']) {
      d1.sqlite.exec(`INSERT INTO currencies (code, name, decimals, decimal_separator, group_separator) VALUES ('${code}', '${code}', 2, '.', ',')`)
    }
    const { status, body } = await call('POST', '/v1/currencies', sek)
    expect(status).toBe(422)
    expect(body.code).toBe('LIMIT_REACHED')
  })

  it('Frankfurter down: 503 UPSTREAM_UNAVAILABLE and nothing is added', async () => {
    frankfurter(500)
    expect((await call('POST', '/v1/currencies', sek)).status).toBe(503)
    expect((await call('GET', '/v1/currencies/SEK', undefined, null)).status).toBe(404)
  })

  it('a switched-off currency is refused in a calculation', async () => {
    await call('PATCH', '/v1/currencies/CHF', { enabled: false })
    const calc = await call('POST', '/v1/calculate', { bill: 10, tipPercent: 10, people: 1, currency: 'CHF' }, null)
    expect(calc.body.code).toBe('CURRENCY_DISABLED')
  })
})
