// Stage 7: saved bills. Matches Postman folders 5.5 and 5.6.
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app'
import { createFakeD1, type FakeD1 } from './fakeD1'

const app = createApp()
let d1: FakeD1
const secrets = {
  ADMIN_PASSWORD: ['admin', 'test', 'pw'].join('-'),
  DEMO_PASSWORD: ['demo', 'test', 'pw'].join('-'),
  TOKEN_SECRET: 'x'.repeat(48),
}
const env = () => ({ COMMIT_SHA: 'test', DB: d1.db, ...secrets })
let admin = ''
let demo = ''

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Res = { status: number; body: any; res: Response }
async function call(method: string, path: string, body?: unknown, token: string | null = demo): Promise<Res> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await app.request(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }, env())
  const text = await res.text()
  return { status: res.status, body: text ? JSON.parse(text) : null, res }
}

const dinner = { bill: 120.5, tipPercent: 12, people: 3, currency: 'ILS', note: 'Dinner in Tel Aviv' }

beforeEach(async () => {
  d1 = createFakeD1()
  admin = (await call('POST', '/v1/auth/token', { username: 'admin', password: secrets.ADMIN_PASSWORD }, null)).body.token
  demo = (await call('POST', '/v1/auth/token', { username: 'demo', password: secrets.DEMO_PASSWORD }, null)).body.token
})

describe('the full life of one bill (Postman 5.5)', () => {
  it('POST, list, GET, PUT, PATCH, DELETE, then 404', async () => {
    const created = await call('POST', '/v1/bills', dinner)
    expect(created.status).toBe(201)
    const id = created.body.id
    expect(id).toMatch(/^[0-9a-f-]{36}$/)
    expect(created.res.headers.get('Location')).toBe(`/v1/bills/${id}`)
    expect(created.body).toMatchObject({ owner: 'demo', bill: 120.5, tipPercent: 12, people: 3, currency: 'ILS', note: 'Dinner in Tel Aviv' })
    expect(created.body.tipAmount).toBeCloseTo(14.46, 6)
    expect(created.body.total).toBeCloseTo(134.96, 6)
    expect(created.body.formatted.total).toBe('134.96')
    expect(created.body.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)

    const list = await call('GET', '/v1/bills?limit=10&offset=0')
    expect(list.status).toBe(200)
    expect(list.body).toMatchObject({ total: 1, limit: 10, offset: 0 })
    expect(list.body.items.map((b: { id: string }) => b.id)).toContain(id)

    const read = await call('GET', `/v1/bills/${id}`)
    expect(read.status).toBe(200)
    expect(read.body.note).toBe('Dinner in Tel Aviv')

    const put = await call('PUT', `/v1/bills/${id}`, { bill: 200, tipPercent: 10, people: 4, currency: 'ILS', note: 'Dinner, corrected' })
    expect(put.status).toBe(200)
    expect(put.body).toMatchObject({ bill: 200, people: 4, total: 220, totalPerPerson: 55, note: 'Dinner, corrected' })

    const patch = await call('PATCH', `/v1/bills/${id}`, { tipPercent: 15 })
    expect(patch.status).toBe(200)
    expect(patch.body).toMatchObject({ tipPercent: 15, people: 4, total: 230, note: 'Dinner, corrected' })

    const del = await call('DELETE', `/v1/bills/${id}`)
    expect(del.status).toBe(204)
    expect(del.body).toBeNull()

    const gone = await call('GET', `/v1/bills/${id}`)
    expect(gone.status).toBe(404)
    expect(gone.body.code).toBe('BILL_NOT_FOUND')
  })

  it('PUT without a note clears the note', async () => {
    const { body } = await call('POST', '/v1/bills', dinner)
    expect((await call('PUT', `/v1/bills/${body.id}`, { bill: 10, tipPercent: 10, people: 1, currency: 'ILS' })).body.note).toBeNull()
  })

  it('pages through bills, newest first', async () => {
    for (const bill of [1, 2, 3]) await call('POST', '/v1/bills', { ...dinner, bill })
    const page = await call('GET', '/v1/bills?limit=2&offset=0')
    expect(page.body.total).toBe(3)
    expect(page.body.items).toHaveLength(2)
    const rest = await call('GET', '/v1/bills?limit=2&offset=2')
    expect(rest.body.items).toHaveLength(1)
  })

  it('a HUF bill is written without decimals', async () => {
    const { body } = await call('POST', '/v1/bills', { bill: 10000, tipPercent: 15, people: 1, currency: 'HUF' })
    expect(body.formatted.total).toBe('11 500')
  })
})

describe('refused bill requests (Postman 5.6)', () => {
  it('no token: 401 TOKEN_MISSING', async () => {
    expect((await call('GET', '/v1/bills', undefined, null)).body.code).toBe('TOKEN_MISSING')
    expect((await call('POST', '/v1/bills', dinner, null)).status).toBe(401)
  })

  it('sending a total: 400 FIELD_NOT_ALLOWED on field total', async () => {
    const { status, body } = await call('POST', '/v1/bills', { bill: 100, tipPercent: 10, people: 2, currency: 'USD', total: 1 })
    expect(status).toBe(400)
    expect(body.code).toBe('FIELD_NOT_ALLOWED')
    expect(body.errors[0].field).toBe('total')
  })

  it('id abc: 400 FIELD_TYPE', async () => {
    expect((await call('GET', '/v1/bills/abc')).body.code).toBe('FIELD_TYPE')
  })

  it('an id that does not exist: 404 BILL_NOT_FOUND', async () => {
    const { status, body } = await call('GET', '/v1/bills/00000000-0000-4000-8000-000000000000')
    expect(status).toBe(404)
    expect(body.code).toBe('BILL_NOT_FOUND')
  })

  it("the demo user can't see, change or delete the admin's bill (404, not 403)", async () => {
    const adminBill = await call('POST', '/v1/bills', { ...dinner, currency: 'EUR', note: "Admin's coffee" }, admin)
    expect(adminBill.status).toBe(201)
    expect(adminBill.body.owner).toBe('admin')
    const id = adminBill.body.id
    expect((await call('GET', `/v1/bills/${id}`)).body.code).toBe('BILL_NOT_FOUND')
    expect((await call('PATCH', `/v1/bills/${id}`, { tipPercent: 1 })).status).toBe(404)
    expect((await call('PUT', `/v1/bills/${id}`, { bill: 1, tipPercent: 1, people: 1, currency: 'EUR' })).status).toBe(404)
    expect((await call('DELETE', `/v1/bills/${id}`)).status).toBe(404)
    expect((await call('GET', '/v1/bills')).body.total).toBe(0)
    expect((await call('DELETE', `/v1/bills/${id}`, undefined, admin)).status).toBe(204)
  })

  it('rules are the same as for the calculation', async () => {
    expect((await call('POST', '/v1/bills', { ...dinner, tipPercent: 101 })).body.code).toBe('TIP_OUT_OF_RANGE')
    expect((await call('POST', '/v1/bills', { ...dinner, people: 6 })).body.code).toBe('PEOPLE_OUT_OF_RANGE')
    expect((await call('POST', '/v1/bills', { ...dinner, currency: 'SEK' })).body.code).toBe('CURRENCY_UNKNOWN')
    expect((await call('POST', '/v1/bills', { ...dinner, bill: undefined })).body.code).toBe('FIELD_REQUIRED')
  })

  it('a note longer than 200 characters: 400 FIELD_TYPE', async () => {
    expect((await call('POST', '/v1/bills', { ...dinner, note: 'x'.repeat(201) })).body.code).toBe('FIELD_TYPE')
  })

  it('PATCH with an empty body: 400 FIELD_REQUIRED', async () => {
    const { body } = await call('POST', '/v1/bills', dinner)
    expect((await call('PATCH', `/v1/bills/${body.id}`, {})).body.code).toBe('FIELD_REQUIRED')
  })

  it('limit 51 or offset -1: 400 FIELD_TYPE', async () => {
    expect((await call('GET', '/v1/bills?limit=51')).body.code).toBe('FIELD_TYPE')
    expect((await call('GET', '/v1/bills?offset=-1')).body.code).toBe('FIELD_TYPE')
  })

  it('more than 100 bills for one user: 422 LIMIT_REACHED', async () => {
    const insert = d1.sqlite.prepare(
      "INSERT INTO bills (id, owner, bill, tip_percent, people, currency, tip_amount, total, tip_per_person, total_per_person) VALUES (?, 'demo', 1, 0, 1, 'USD', 0, 1, 0, 1)",
    )
    for (let i = 0; i < 100; i++) insert.run(crypto.randomUUID())
    expect((await call('POST', '/v1/bills', dinner)).body.code).toBe('LIMIT_REACHED')
    expect((await call('POST', '/v1/bills', dinner, admin)).status).toBe(201)
  })

  it('DELETE on the list: 405 with Allow GET, POST', async () => {
    const { status, res } = await call('DELETE', '/v1/bills')
    expect(status).toBe(405)
    expect(res.headers.get('Allow')).toContain('POST')
  })
})

describe('currencies and bills', () => {
  it('a currency used by a bill cannot be deleted: 409 CURRENCY_IN_USE', async () => {
    await call('POST', '/v1/bills', { ...dinner, currency: 'CHF' })
    const { status, body } = await call('DELETE', '/v1/currencies/CHF', undefined, admin)
    expect(status).toBe(409)
    expect(body.code).toBe('CURRENCY_IN_USE')
  })

  it('a switched-off currency cannot be used for a new bill: 422 CURRENCY_DISABLED', async () => {
    await call('PATCH', '/v1/currencies/CHF', { enabled: false }, admin)
    expect((await call('POST', '/v1/bills', { ...dinner, currency: 'CHF' })).body.code).toBe('CURRENCY_DISABLED')
  })
})
