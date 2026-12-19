// Stage 5: logging in and checking tokens and roles. Matches Postman folder 5.0.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'
import { sign } from 'hono/jwt'
import { createApp } from '../src/app'
import type { AppEnv } from '../src/env'
import { requireRole, sameText, TOKEN_ISSUER } from '../src/lib/auth'
import { ApiError, problemFromError } from '../src/lib/errors'

// Test-only values, built at run time.
const env = {
  COMMIT_SHA: 'test',
  ADMIN_PASSWORD: ['admin', 'test', 'pw'].join('-'),
  DEMO_PASSWORD: ['demo', 'test', 'pw'].join('-'),
  TOKEN_SECRET: 'x'.repeat(48),
}
const app = createApp()

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function login(body: unknown, e: Record<string, unknown> = env): Promise<{ status: number; body: any; res: Response }> {
  const res = await app.request(
    '/v1/auth/token',
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
    e,
  )
  return { status: res.status, body: await res.json(), res }
}

// A tiny app that uses the same role check as the real write endpoints will.
const guarded = new Hono<AppEnv>()
guarded.get('/admin-only', requireRole('admin'), (c) => c.json({ user: c.get('user') }))
guarded.get('/any-user', requireRole('admin', 'user'), (c) => c.json({ user: c.get('user') }))
guarded.onError((err, c) => (err instanceof ApiError ? problemFromError(c, err) : c.text('boom', 500)))
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function callGuarded(path: string, token?: string): Promise<{ status: number; body: any; res: Response }> {
  const res = await guarded.request(path, { headers: token === undefined ? {} : { Authorization: token } }, env)
  return { status: res.status, body: await res.json(), res }
}

afterEach(() => vi.useRealTimers())

describe('POST /v1/auth/token', () => {
  it('admin gets a token for 1 hour with role admin', async () => {
    const { status, body, res } = await login({ username: 'admin', password: env.ADMIN_PASSWORD })
    expect(status).toBe(200)
    expect(body).toMatchObject({ tokenType: 'Bearer', expiresIn: 3600, role: 'admin' })
    expect(body.token.split('.')).toHaveLength(3)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })

  it('demo gets a token with role user', async () => {
    const { status, body } = await login({ username: 'demo', password: env.DEMO_PASSWORD })
    expect(status).toBe(200)
    expect(body.role).toBe('user')
  })

  it('wrong password: 401 BAD_CREDENTIALS and no token', async () => {
    const { status, body, res } = await login({ username: 'admin', password: env.DEMO_PASSWORD })
    expect(status).toBe(401)
    expect(res.headers.get('Content-Type')).toContain('application/problem+json')
    expect(body.code).toBe('BAD_CREDENTIALS')
    expect(body).not.toHaveProperty('token')
  })

  it('unknown user: the same 401 BAD_CREDENTIALS', async () => {
    expect((await login({ username: 'root', password: env.ADMIN_PASSWORD })).body.code).toBe('BAD_CREDENTIALS')
  })

  it('a user whose password secret is not set cannot log in', async () => {
    const { status } = await login({ username: 'demo', password: '' + env.DEMO_PASSWORD }, { ...env, DEMO_PASSWORD: undefined })
    expect(status).toBe(401)
  })

  it('missing password: 400 FIELD_REQUIRED', async () => {
    const { status, body } = await login({ username: 'admin' })
    expect(status).toBe(400)
    expect(body.code).toBe('FIELD_REQUIRED')
    expect(body.errors[0].field).toBe('password')
  })

  it('password as a number: 400 FIELD_TYPE', async () => {
    expect((await login({ username: 'admin', password: 123 })).body.code).toBe('FIELD_TYPE')
  })

  it('extra field: 400 FIELD_NOT_ALLOWED', async () => {
    expect((await login({ username: 'admin', password: env.ADMIN_PASSWORD, role: 'admin' })).body.code).toBe('FIELD_NOT_ALLOWED')
  })

  it('without TOKEN_SECRET the server answers 500 and hides why', async () => {
    const { status, body } = await login({ username: 'admin', password: env.ADMIN_PASSWORD }, { ...env, TOKEN_SECRET: undefined })
    expect(status).toBe(500)
    expect(body.code).toBe('INTERNAL')
  })

  it('GET is 405 with Allow: POST', async () => {
    const res = await app.request('/v1/auth/token', {}, env)
    expect(res.status).toBe(405)
    expect(res.headers.get('Allow')).toContain('POST')
  })
})

describe('requireRole', () => {
  async function tokenFor(username: string, password: string): Promise<string> {
    return (await login({ username, password })).body.token
  }

  it('lets admin into an admin-only route', async () => {
    const { status, body } = await callGuarded('/admin-only', `Bearer ${await tokenFor('admin', env.ADMIN_PASSWORD)}`)
    expect(status).toBe(200)
    expect(body.user).toEqual({ username: 'admin', role: 'admin' })
  })

  it('demo user gets 403 FORBIDDEN_ROLE on an admin-only route', async () => {
    const { status, body } = await callGuarded('/admin-only', `Bearer ${await tokenFor('demo', env.DEMO_PASSWORD)}`)
    expect(status).toBe(403)
    expect(body.code).toBe('FORBIDDEN_ROLE')
  })

  it('demo user may use a route open to both roles', async () => {
    expect((await callGuarded('/any-user', `Bearer ${await tokenFor('demo', env.DEMO_PASSWORD)}`)).status).toBe(200)
  })

  it('no header: 401 TOKEN_MISSING with WWW-Authenticate: Bearer', async () => {
    const { status, body, res } = await callGuarded('/any-user')
    expect(status).toBe(401)
    expect(body.code).toBe('TOKEN_MISSING')
    expect(res.headers.get('WWW-Authenticate')).toBe('Bearer')
  })

  it('made-up token: 401 TOKEN_INVALID', async () => {
    expect((await callGuarded('/any-user', `Bearer ${['made', 'up', 'value'].join('-')}`)).body.code).toBe('TOKEN_INVALID')
  })

  it('header without Bearer: 401 TOKEN_INVALID', async () => {
    expect((await callGuarded('/any-user', await tokenFor('admin', env.ADMIN_PASSWORD))).body.code).toBe('TOKEN_INVALID')
  })

  it('token signed with another secret: 401 TOKEN_INVALID', async () => {
    const now = Math.floor(Date.now() / 1000)
    const forged = await sign({ sub: 'admin', role: 'admin', iss: TOKEN_ISSUER, iat: now, exp: now + 60 }, 'y'.repeat(48), 'HS256')
    expect((await callGuarded('/admin-only', `Bearer ${forged}`)).body.code).toBe('TOKEN_INVALID')
  })

  it('token that claims admin for the demo user: 401 TOKEN_INVALID', async () => {
    const now = Math.floor(Date.now() / 1000)
    const forged = await sign({ sub: 'demo', role: 'admin', iss: TOKEN_ISSUER, iat: now, exp: now + 60 }, env.TOKEN_SECRET, 'HS256')
    expect((await callGuarded('/admin-only', `Bearer ${forged}`)).body.code).toBe('TOKEN_INVALID')
  })

  it('token older than 1 hour: 401 TOKEN_EXPIRED', async () => {
    const token = await tokenFor('admin', env.ADMIN_PASSWORD)
    vi.useFakeTimers()
    vi.setSystemTime(Date.now() + 3601 * 1000)
    expect((await callGuarded('/admin-only', `Bearer ${token}`)).body.code).toBe('TOKEN_EXPIRED')
  })
})

describe('sameText', () => {
  it('compares strings', async () => {
    expect(await sameText('abc', 'abc')).toBe(true)
    expect(await sameText('abc', 'abd')).toBe(false)
    expect(await sameText('', 'a')).toBe(false)
  })
})
