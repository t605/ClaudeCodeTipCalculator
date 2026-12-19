// Currencies: anyone may read them; only the admin may add, replace, change or delete them.
import { Hono, type Context } from 'hono'
import type { AppEnv } from '../env'
import { ApiError } from '../lib/errors'
import {
  countCurrencies,
  deleteCurrency,
  findCurrency,
  insertCurrency,
  listCurrencies,
  updateCurrency,
  MAX_CURRENCIES,
  type Currency,
  type CurrencyFields,
} from '../lib/currencies'
import { CURRENCY_CODE, readCurrencyCode, readInteger, rejectUnknownFields, throwIfIssues, type Issue } from '../lib/validate'
import { requireDb } from '../lib/db'
import { requireRole } from '../lib/auth'
import { fetchCurrencyName, DEFAULT_FRANKFURTER_URL } from '../lib/frankfurter'
import { readJsonObject as readJson } from '../lib/body'
import { countBillsInCurrency } from '../lib/bills'

const DECIMAL_SEPARATORS = ['.', ',']
const GROUP_SEPARATORS = [',', '.', ' ', "'", '']
const EDITABLE = ['name', 'decimals', 'decimalSeparator', 'groupSeparator', 'enabled'] as const

function pathCode(c: Context<AppEnv>): string {
  const code = c.req.param('code') ?? ''
  if (!CURRENCY_CODE.test(code)) {
    throw new ApiError(400, 'CODE_FORMAT', 'Bad request', 'A currency code is 3 capital letters, for example USD', [
      { field: 'code', message: 'must be 3 capital letters' },
    ])
  }
  return code
}

async function existing(db: D1Database, code: string): Promise<Currency> {
  const currency = await findCurrency(db, code)
  if (!currency) throw new ApiError(404, 'CURRENCY_NOT_FOUND', 'Not found', `There is no currency ${code}`)
  return currency
}

/** Reads the editable fields that are present; `required` lists the ones that must be there. */
function readFields(body: Record<string, unknown>, required: readonly string[], issues: Issue[]): Partial<CurrencyFields> {
  const out: Partial<CurrencyFields> = {}
  const missing = (field: string) => {
    if (required.includes(field)) issues.push({ field, code: 'FIELD_REQUIRED', status: 400, message: `${field} is required` })
  }
  const wrong = (field: string, message: string) => issues.push({ field, code: 'FIELD_TYPE', status: 400, message })

  if (body.name === undefined || body.name === null) missing('name')
  else if (typeof body.name !== 'string' || body.name.trim() === '' || body.name.trim().length > 60) wrong('name', 'name must be text of 1 to 60 characters')
  else out.name = body.name.trim()

  if (body.decimals === undefined || body.decimals === null) missing('decimals')
  else {
    const n = readInteger(body, 'decimals', issues)
    if (n !== undefined && (n < 0 || n > 3)) wrong('decimals', 'decimals must be 0, 1, 2 or 3')
    else if (n !== undefined) out.decimals = n
  }

  if (body.decimalSeparator === undefined || body.decimalSeparator === null) missing('decimalSeparator')
  else if (typeof body.decimalSeparator !== 'string' || !DECIMAL_SEPARATORS.includes(body.decimalSeparator)) wrong('decimalSeparator', 'decimalSeparator must be "." or ","')
  else out.decimalSeparator = body.decimalSeparator

  if (body.groupSeparator === undefined || body.groupSeparator === null) missing('groupSeparator')
  else if (typeof body.groupSeparator !== 'string' || !GROUP_SEPARATORS.includes(body.groupSeparator)) wrong('groupSeparator', 'groupSeparator must be ",", ".", " ", "\'" or ""')
  else out.groupSeparator = body.groupSeparator

  if (body.enabled === undefined || body.enabled === null) missing('enabled')
  else if (typeof body.enabled !== 'boolean') wrong('enabled', 'enabled must be true or false')
  else out.enabled = body.enabled

  return out
}

/** The two separators must differ, or 1.234.50 could not be read. */
function checkSeparators(f: CurrencyFields, issues: Issue[]): void {
  if (f.decimalSeparator === f.groupSeparator) {
    issues.push({ field: 'groupSeparator', code: 'FIELD_TYPE', status: 400, message: 'groupSeparator must differ from decimalSeparator' })
  }
}

/** The default currency must stay switched on. */
function keepDefaultOn(current: Currency, next: CurrencyFields): void {
  if (current.isDefault && !next.enabled) {
    throw new ApiError(409, 'CURRENCY_IS_DEFAULT', 'Conflict', `${current.code} is the default currency and must stay switched on`)
  }
}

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
  const code = pathCode(c)
  return c.json(await existing(requireDb(c), code))
})

// POST: add a currency that Frankfurter knows. The name comes from Frankfurter unless sent.
currencyRoutes.post('/v1/currencies', requireRole('admin'), async (c) => {
  const db = requireDb(c)
  const input = await readJson(c)
  const issues: Issue[] = []
  rejectUnknownFields(input, ['code', ...EDITABLE], issues)
  const code = readCurrencyCode(input, 'code', issues)
  const fields = readFields(input, ['decimals', 'decimalSeparator', 'groupSeparator'], issues)
  const full = { name: fields.name ?? '', enabled: fields.enabled ?? true, ...fields } as CurrencyFields
  if (fields.decimalSeparator !== undefined && fields.groupSeparator !== undefined) checkSeparators(full, issues)
  throwIfIssues(issues)

  if (await findCurrency(db, code as string)) {
    throw new ApiError(409, 'CURRENCY_EXISTS', 'Conflict', `${code} is already in the list`)
  }
  if ((await countCurrencies(db)) >= MAX_CURRENCIES) {
    throw new ApiError(422, 'LIMIT_REACHED', 'Unprocessable request', `The list may hold at most ${MAX_CURRENCIES} currencies`)
  }
  const frankfurterName = await fetchCurrencyName(code as string, c.env?.FRANKFURTER_URL || DEFAULT_FRANKFURTER_URL)
  if (frankfurterName === null) {
    throw new ApiError(422, 'CURRENCY_UNKNOWN', 'Unprocessable request', `Frankfurter does not know the currency ${code}`, [
      { field: 'code', message: `${code} is not a currency Frankfurter knows` },
    ])
  }
  full.name = fields.name ?? frankfurterName
  await insertCurrency(db, code as string, full)
  const created = await existing(db, code as string)
  c.header('Location', `/v1/currencies/${code}`)
  return c.json(created, 201)
})

// PUT: replace every editable field.
currencyRoutes.put('/v1/currencies/:code', requireRole('admin'), async (c) => {
  const db = requireDb(c)
  const code = pathCode(c)
  const input = await readJson(c)
  const issues: Issue[] = []
  rejectUnknownFields(input, EDITABLE, issues)
  const fields = readFields(input, EDITABLE, issues) as CurrencyFields
  if (fields.decimalSeparator !== undefined && fields.groupSeparator !== undefined) checkSeparators(fields, issues)
  throwIfIssues(issues)
  const current = await existing(db, code)
  keepDefaultOn(current, fields)
  await updateCurrency(db, code, fields)
  return c.json(await existing(db, code))
})

// PATCH: change only the fields that are sent.
currencyRoutes.patch('/v1/currencies/:code', requireRole('admin'), async (c) => {
  const db = requireDb(c)
  const code = pathCode(c)
  const input = await readJson(c)
  const issues: Issue[] = []
  rejectUnknownFields(input, EDITABLE, issues)
  if (Object.keys(input).length === 0) {
    issues.push({ field: 'body', code: 'FIELD_REQUIRED', status: 400, message: `Send at least one of ${EDITABLE.join(', ')}` })
  }
  const changes = readFields(input, [], issues)
  throwIfIssues(issues)
  const current = await existing(db, code)
  const next: CurrencyFields = {
    name: changes.name ?? current.name,
    decimals: changes.decimals ?? current.decimals,
    decimalSeparator: changes.decimalSeparator ?? current.decimalSeparator,
    groupSeparator: changes.groupSeparator ?? current.groupSeparator,
    enabled: changes.enabled ?? current.enabled,
  }
  checkSeparators(next, issues)
  throwIfIssues(issues)
  keepDefaultOn(current, next)
  await updateCurrency(db, code, next)
  return c.json(await existing(db, code))
})

// DELETE: remove a currency; the default one stays.
currencyRoutes.delete('/v1/currencies/:code', requireRole('admin'), async (c) => {
  const db = requireDb(c)
  const code = pathCode(c)
  const current = await existing(db, code)
  if (current.isDefault) {
    throw new ApiError(409, 'CURRENCY_IS_DEFAULT', 'Conflict', `${code} is the default currency and cannot be deleted`)
  }
  const inUse = await countBillsInCurrency(db, code)
  if (inUse > 0) {
    throw new ApiError(409, 'CURRENCY_IN_USE', 'Conflict', `${inUse} saved bill(s) use ${code}; switch it off instead, or delete those bills first`)
  }
  await deleteCurrency(db, code)
  return c.body(null, 204)
})
