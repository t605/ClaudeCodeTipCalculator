// POST /v1/admin/reset: the admin puts the test data back to the start (8 currencies, 0 bills).
import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { requireRole } from '../lib/auth'
import { requireDb } from '../lib/db'
import { resetTestData } from '../lib/reset'

export const adminRoutes = new Hono<AppEnv>()

adminRoutes.use('/v1/admin/*', requireRole('admin'))

adminRoutes.post('/v1/admin/reset', async (c) => {
  const result = await resetTestData(requireDb(c))
  console.log('Test data reset by admin', result)
  return c.json(result)
})
