import type { Context } from 'hono'
import type { AppEnv } from '../env'
import { ApiError } from './errors'

/** The D1 database, or 503 DB_UNAVAILABLE when the Worker has none bound. */
export function requireDb(c: Context<AppEnv>): D1Database {
  const db = c.env?.DB
  if (!db) throw new ApiError(503, 'DB_UNAVAILABLE', 'Service unavailable', 'The database is not configured')
  return db
}
