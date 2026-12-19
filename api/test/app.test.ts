// Stage 1: the skeleton. Every answer here must match what Postman folder 5 expects.
import { describe, expect, it } from 'vitest'
import { Hono } from 'hono'
import { createApp, API_VERSION } from '../src/app'
import { readJsonObject, MAX_BODY_BYTES } from '../src/lib/body'
import { ApiError, ERROR_DOCS_URL, problemFromError } from '../src/lib/errors'

const env = { COMMIT_SHA: 'abc1234' }
const app = createApp()
const call = (path: string, init?: RequestInit) => app.request(path, init, env)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const json = (res: Response): Promise<any> => res.json()

describe('GET /v1/health', () => {
  it('answers 200 with status ok', async () => {
    const res = await call('/v1/health')
    expect(res.status).toBe(200)
    expect(await json(res)).toMatchObject({ status: 'ok' })
  })

  it('sends a request id header', async () => {
    const res = await call('/v1/health')
    expect(res.headers.get('X-Request-Id')).toBeTruthy()
  })
})

describe('GET /v1/version', () => {
  it('answers 200 with a semantic version and the commit', async () => {
    const res = await call('/v1/version')
    expect(res.status).toBe(200)
    const body = await json(res)
    expect(body.version).toBe(API_VERSION)
    expect(body.version).toMatch(/^\d+\.\d+\.\d+$/)
    expect(body.commit).toBe('abc1234')
  })
})

describe('unknown path', () => {
  it('answers 404 problem+json with code ROUTE_NOT_FOUND', async () => {
    const res = await call('/v1/currencie')
    expect(res.status).toBe(404)
    expect(res.headers.get('Content-Type')).toContain('application/problem+json')
    const body = await json(res)
    expect(body).toMatchObject({
      type: ERROR_DOCS_URL,
      status: 404,
      code: 'ROUTE_NOT_FOUND',
      instance: '/v1/currencie',
    })
    expect(body.title).toBeTypeOf('string')
    expect(body.detail).toBeTypeOf('string')
    expect(body.requestId).toBeTruthy()
  })
})

describe('wrong method on a known path', () => {
  it('answers 405 with an Allow header and code METHOD_NOT_ALLOWED', async () => {
    const res = await call('/v1/health', { method: 'DELETE' })
    expect(res.status).toBe(405)
    expect(res.headers.get('Allow')).toContain('GET')
    expect(res.headers.get('Content-Type')).toContain('application/problem+json')
    expect((await json(res)).code).toBe('METHOD_NOT_ALLOWED')
  })
})

describe('CORS', () => {
  it('allows the live site', async () => {
    const res = await call('/v1/health', { headers: { Origin: 'https://t605.github.io' } })
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://t605.github.io')
  })

  it('does not allow other sites', async () => {
    const res = await call('/v1/health', { headers: { Origin: 'https://example.com' } })
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull()
  })
})

describe('unexpected errors', () => {
  it('answer 500 with code INTERNAL and no internal details', async () => {
    const broken = createApp()
    broken.get('/v1/boom', () => {
      throw new Error('secret stack detail')
    })
    const res = await broken.request('/v1/boom', undefined, env)
    expect(res.status).toBe(500)
    const body = await json(res)
    expect(body.code).toBe('INTERNAL')
    expect(JSON.stringify(body)).not.toContain('secret stack detail')
  })
})

describe('readJsonObject (used by every POST, PUT and PATCH)', () => {
  const echo = new Hono()
  echo.post('/echo', async (c) => c.json(await readJsonObject(c)))
  echo.onError((err, c) => (err instanceof ApiError ? problemFromError(c, err) : c.text('unexpected', 500)))
  const post = (body: string, contentType = 'application/json') =>
    echo.request('/echo', { method: 'POST', body, headers: { 'Content-Type': contentType } })

  it('returns the object', async () => {
    const res = await post('{"bill": 100}')
    expect(res.status).toBe(200)
    expect(await json(res)).toEqual({ bill: 100 })
  })

  it('refuses a body that is not JSON with 415', async () => {
    const res = await post('bill=100', 'text/plain')
    expect(res.status).toBe(415)
    expect((await json(res)).code).toBe('UNSUPPORTED_MEDIA_TYPE')
  })

  it('refuses broken JSON with 400 INVALID_JSON', async () => {
    const res = await post('{"bill": ')
    expect(res.status).toBe(400)
    expect((await json(res)).code).toBe('INVALID_JSON')
  })

  it('refuses a JSON list with 400 INVALID_JSON', async () => {
    const res = await post('[1, 2]')
    expect(res.status).toBe(400)
    expect((await json(res)).code).toBe('INVALID_JSON')
  })

  it('refuses a body over 10 KB with 413', async () => {
    const res = await post(JSON.stringify({ note: 'x'.repeat(MAX_BODY_BYTES) }))
    expect(res.status).toBe(413)
    expect((await json(res)).code).toBe('BODY_TOO_LARGE')
  })
})
