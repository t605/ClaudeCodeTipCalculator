// POST /v1/auth/token: log in with a name and password, get a token for 1 hour.
import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { readJsonObject } from '../lib/body'
import { ApiError } from '../lib/errors'
import { checkPassword, issueToken, TOKEN_TTL_SECONDS } from '../lib/auth'
import { rejectUnknownFields, throwIfIssues, type Issue } from '../lib/validate'

function readText(body: Record<string, unknown>, field: string, issues: Issue[]): string | undefined {
  const value = body[field]
  if (value === undefined || value === null || value === '') {
    issues.push({ field, code: 'FIELD_REQUIRED', status: 400, message: `${field} is required` })
    return undefined
  }
  if (typeof value !== 'string') {
    issues.push({ field, code: 'FIELD_TYPE', status: 400, message: `${field} must be a string` })
    return undefined
  }
  return value
}

export const authRoutes = new Hono<AppEnv>()

authRoutes.post('/v1/auth/token', async (c) => {
  const body = await readJsonObject(c)
  const issues: Issue[] = []
  rejectUnknownFields(body, ['username', 'password'], issues)
  const username = readText(body, 'username', issues)
  const password = readText(body, 'password', issues)
  throwIfIssues(issues)

  const user = await checkPassword(c, username as string, password as string)
  if (!user) {
    throw new ApiError(401, 'BAD_CREDENTIALS', 'Unauthorized', 'Wrong user name or password')
  }
  const token = await issueToken(c, user)
  c.header('Cache-Control', 'no-store')
  return c.json({ token, tokenType: 'Bearer', expiresIn: TOKEN_TTL_SECONDS, role: user.role })
})
