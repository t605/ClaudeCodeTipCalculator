// Login and roles. POST /v1/auth/token gives a signed token (JWT, HS256) for 1 hour;
// write endpoints call requireRole() to check it.
import type { Context, MiddlewareHandler } from 'hono'
import { sign, verify } from 'hono/jwt'
import type { AppEnv } from '../env'
import { ApiError } from './errors'

export type Role = 'admin' | 'user'

/** Token lifetime in seconds. */
export const TOKEN_TTL_SECONDS = 3600
export const TOKEN_ISSUER = 'tip-calculator-api'

/** The two accounts. Their passwords are Worker secrets and are never in the repository. */
export const USERS: Record<string, { role: Role; secret: 'ADMIN_PASSWORD' | 'DEMO_PASSWORD' }> = {
  admin: { role: 'admin', secret: 'ADMIN_PASSWORD' },
  demo: { role: 'user', secret: 'DEMO_PASSWORD' },
}

export interface TokenUser {
  username: string
  role: Role
}

async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
}

/** Compares two strings in the same time whatever they hold, so timing tells an attacker nothing. */
export async function sameText(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([sha256(a), sha256(b)])
  let diff = 0
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i]
  return diff === 0
}

function tokenSecret(c: Context<AppEnv>): string {
  const secret = c.env?.TOKEN_SECRET
  if (!secret || secret.length < 32) {
    console.error('TOKEN_SECRET is missing or shorter than 32 characters')
    throw new ApiError(500, 'INTERNAL', 'Internal server error', 'Login is not configured on the server')
  }
  return secret
}

/** The user if the name and password match, otherwise null. */
export async function checkPassword(c: Context<AppEnv>, username: string, password: string): Promise<TokenUser | null> {
  const account = USERS[username]
  const expected = account ? c.env?.[account.secret] : undefined
  // Compare even when the user is unknown, so both cases take the same time.
  const matches = await sameText(password, expected ?? '\u0000no-password-set')
  if (!account || !expected || !matches) return null
  return { username, role: account.role }
}

export async function issueToken(c: Context<AppEnv>, user: TokenUser): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  return sign(
    { sub: user.username, role: user.role, iss: TOKEN_ISSUER, iat: now, exp: now + TOKEN_TTL_SECONDS },
    tokenSecret(c),
    'HS256',
  )
}

function unauthorized(code: 'TOKEN_MISSING' | 'TOKEN_INVALID' | 'TOKEN_EXPIRED', detail: string): ApiError {
  return new ApiError(401, code, 'Unauthorized', detail, undefined, { 'WWW-Authenticate': 'Bearer' })
}

/** The user from the Authorization header, or 401 TOKEN_MISSING / TOKEN_INVALID / TOKEN_EXPIRED. */
export async function readToken(c: Context<AppEnv>): Promise<TokenUser> {
  const header = c.req.header('Authorization')
  if (!header) throw unauthorized('TOKEN_MISSING', 'Send the token as Authorization: Bearer <token>')
  const match = /^Bearer\s+(\S+)$/i.exec(header)
  if (!match) throw unauthorized('TOKEN_INVALID', 'The Authorization header must look like Bearer <token>')
  const secret = tokenSecret(c)
  let payload: Record<string, unknown>
  try {
    payload = (await verify(match[1], secret, { alg: 'HS256', iss: TOKEN_ISSUER })) as Record<string, unknown>
  } catch (err) {
    if (err instanceof Error && err.name === 'JwtTokenExpired') {
      throw unauthorized('TOKEN_EXPIRED', 'The token is older than 1 hour, log in again')
    }
    throw unauthorized('TOKEN_INVALID', 'The token was not issued by this API')
  }
  const username = payload.sub
  const role = payload.role
  if (typeof username !== 'string' || (role !== 'admin' && role !== 'user') || USERS[username]?.role !== role) {
    throw unauthorized('TOKEN_INVALID', 'The token was not issued by this API')
  }
  return { username, role }
}

/** Lets the request through only with a valid token of one of these roles; the user is in c.get('user'). */
export function requireRole(...roles: Role[]): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const user = await readToken(c)
    if (!roles.includes(user.role)) {
      throw new ApiError(403, 'FORBIDDEN_ROLE', 'Forbidden', `This needs the role ${roles.join(' or ')}`)
    }
    c.set('user', user)
    await next()
  }
}
