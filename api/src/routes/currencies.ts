// Reading currencies: GET /v1/currencies and GET /v1/currencies/{code}.
// Adding, changing and deleting currencies come in stage 6.
import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { ApiError } from '../lib/errors'
import { findCurrency, listCurrencies } from '../lib/currencies'
import { CURRENCY_CODE } from '../lib/validate'
import { requireDb } from '../lib/db'

export const currencyRoutes = new Hono<AppEnv>()

currencyRoutes.get('/v1/currencies', async (c) => {
  const enabled = c.req.query('enabled')
  if (enabled !== undefined && enabled !== 'true' && enabled !== 'false') {
    throw new ApiError(400, 'FIELD_TYPE', 'Bad request', 'enabled must be true or false', [
      { field: 'enabled', message: 'enabled must be true or false' },
    ])
  }
  const all = await listCurrencies(requireDb(c), enabled === 'true')
  const items = enabled === 'false' ? all.filter((cur) => !cur.enabled) : all
  return c.json({ items, total: items.length })
})

currencyRoutes.get('/v1/currencies/:code', async (c) => {
  const code = c.req.param('code')
  if (!CURRENCY_CODE.test(code)) {
    throw new ApiError(400, 'CODE_FORMAT', 'Bad request', 'A currency code is 3 capital letters, for example USD', [
      { field: 'code', message: 'must be 3 capital letters' },
    ])
  }
  const currency = await findCurrency(requireDb(c), code)
  if (!currency) throw new ApiError(404, 'CURRENCY_NOT_FOUND', 'Not found', `There is no currency ${code}`)
  return c.json(currency)
})
