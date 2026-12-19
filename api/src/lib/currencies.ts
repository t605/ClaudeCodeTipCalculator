// Currencies in the D1 database.
import { ApiError } from './errors'
import type { MoneyFormat } from '../../../src/money'

export interface Currency {
  code: string
  name: string
  decimals: number
  decimalSeparator: string
  groupSeparator: string
  enabled: boolean
  isDefault: boolean
}

interface CurrencyRow {
  code: string
  name: string
  decimals: number
  decimal_separator: string
  group_separator: string
  enabled: number
  is_default: number
}

const COLUMNS = 'code, name, decimals, decimal_separator, group_separator, enabled, is_default'

function toCurrency(row: CurrencyRow): Currency {
  return {
    code: row.code,
    name: row.name,
    decimals: row.decimals,
    decimalSeparator: row.decimal_separator,
    groupSeparator: row.group_separator,
    enabled: row.enabled === 1,
    isDefault: row.is_default === 1,
  }
}

export function moneyFormat(currency: Currency): MoneyFormat {
  return { decimal: currency.decimalSeparator, group: currency.groupSeparator, decimals: currency.decimals }
}

/** 503 DB_UNAVAILABLE for any database failure; the details go to the log only. */
export async function query<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch (err) {
    console.error('D1 query failed', err)
    throw new ApiError(503, 'DB_UNAVAILABLE', 'Service unavailable', 'The database does not answer, try again later')
  }
}

export async function listCurrencies(db: D1Database, enabledOnly = false): Promise<Currency[]> {
  const sql = `SELECT ${COLUMNS} FROM currencies${enabledOnly ? ' WHERE enabled = 1' : ''} ORDER BY code`
  const { results } = await query(() => db.prepare(sql).all<CurrencyRow>())
  return results.map(toCurrency)
}

export async function findCurrency(db: D1Database, code: string): Promise<Currency | null> {
  const row = await query(() => db.prepare(`SELECT ${COLUMNS} FROM currencies WHERE code = ?`).bind(code).first<CurrencyRow>())
  return row ? toCurrency(row) : null
}

/** true when the database answers a trivial query. */
export async function databaseAnswers(db: D1Database): Promise<boolean> {
  try {
    await db.prepare('SELECT 1').first()
    return true
  } catch (err) {
    console.error('D1 health check failed', err)
    return false
  }
}

/** Most currencies the list may hold, so the free database stays small. */
export const MAX_CURRENCIES = 15

export interface CurrencyFields {
  name: string
  decimals: number
  decimalSeparator: string
  groupSeparator: string
  enabled: boolean
}

export async function countCurrencies(db: D1Database): Promise<number> {
  const n = await query(() => db.prepare('SELECT COUNT(*) AS n FROM currencies').first<number>('n'))
  return n ?? 0
}

export async function insertCurrency(db: D1Database, code: string, f: CurrencyFields): Promise<void> {
  await query(() =>
    db
      .prepare('INSERT INTO currencies (code, name, decimals, decimal_separator, group_separator, enabled, is_default) VALUES (?, ?, ?, ?, ?, ?, 0)')
      .bind(code, f.name, f.decimals, f.decimalSeparator, f.groupSeparator, f.enabled ? 1 : 0)
      .run(),
  )
}

export async function updateCurrency(db: D1Database, code: string, f: CurrencyFields): Promise<void> {
  await query(() =>
    db
      .prepare(
        "UPDATE currencies SET name = ?, decimals = ?, decimal_separator = ?, group_separator = ?, enabled = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE code = ?",
      )
      .bind(f.name, f.decimals, f.decimalSeparator, f.groupSeparator, f.enabled ? 1 : 0, code)
      .run(),
  )
}

export async function deleteCurrency(db: D1Database, code: string): Promise<void> {
  await query(() => db.prepare('DELETE FROM currencies WHERE code = ?').bind(code).run())
}
