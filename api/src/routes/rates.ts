// GET /v1/rates: today's rates between the API's own currencies, from Frankfurter, kept for 1 hour.
import { Hono } from 'hono'
import type { AppEnv } from '../env'
import { CURRENCIES } from '../../../src/money'
import { listCurrencies } from '../lib/currencies'
import { fetchRates, DEFAULT_FRANKFURTER_URL, RATE_CACHE_SECONDS } from '../lib/frankfurter'
import { currencyFormat } from '../lib/tip'
import { CURRENCY_CODE, readCurrencyCode, rejectUnknownFields, throwIfIssues, type Issue } from '../lib/validate'

export const rateRoutes = new Hono<AppEnv>()

rateRoutes.get('/v1/rates', async (c) => {
  const db = c.env?.DB
  const issues: Issue[] = []
  rejectUnknownFields(c.req.queries(), ['base', 'quotes'], issues)
  const base = readCurrencyCode({ base: c.req.query('base') }, 'base', issues)

  // quotes is optional: without it the answer has every switched-on currency except the base.
  const quotesText = c.req.query('quotes')
  let quotes: string[] | undefined
  if (quotesText !== undefined) {
    const parts = quotesText.split(',').map((p) => p.trim())
    if (parts.some((p) => !CURRENCY_CODE.test(p))) {
      issues.push({ field: 'quotes', code: 'CODE_FORMAT', status: 400, message: 'quotes must be codes of 3 capital letters separated by commas, for example ILS,EUR' })
    } else {
      quotes = [...new Set(parts)]
    }
  }
  throwIfIssues(issues)

  await currencyFormat(db, base, 'base', issues)
  for (const quote of quotes ?? []) await currencyFormat(db, quote, 'quotes', issues)
  throwIfIssues(issues)

  if (!quotes) {
    const codes = db ? (await listCurrencies(db, true)).map((cur) => cur.code) : [...CURRENCIES]
    quotes = codes.filter((code) => code !== base)
  }
  quotes.sort()

  const { rates, cached } = await fetchRates(base as string, quotes, c.env?.FRANKFURTER_URL || DEFAULT_FRANKFURTER_URL)
  c.header('Cache-Control', `public, max-age=${RATE_CACHE_SECONDS}`)
  c.header('X-Cache', cached ? 'HIT' : 'MISS')
  return c.json({ base, rates })
})
