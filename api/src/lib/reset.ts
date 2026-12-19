// Puts the test data back to the start: the eight site currencies and no saved bills.
// Runs every night from the Cron Trigger (03:00 UTC) and on POST /v1/admin/reset.
import { query } from './currencies'

/** The same rows as migrations/0002_seed.sql (a test checks that they agree). */
export const SEED_CURRENCIES = [
  { code: 'USD', name: 'US Dollar', decimals: 2, decimalSeparator: '.', groupSeparator: ',', isDefault: true },
  { code: 'EUR', name: 'Euro', decimals: 2, decimalSeparator: ',', groupSeparator: '.', isDefault: false },
  { code: 'GBP', name: 'British Pound', decimals: 2, decimalSeparator: '.', groupSeparator: ',', isDefault: false },
  { code: 'ILS', name: 'Israeli New Shekel', decimals: 2, decimalSeparator: '.', groupSeparator: ',', isDefault: false },
  { code: 'PLN', name: 'Polish Zloty', decimals: 2, decimalSeparator: ',', groupSeparator: ' ', isDefault: false },
  { code: 'CZK', name: 'Czech Koruna', decimals: 2, decimalSeparator: ',', groupSeparator: ' ', isDefault: false },
  { code: 'HUF', name: 'Hungarian Forint', decimals: 0, decimalSeparator: ',', groupSeparator: ' ', isDefault: false },
  { code: 'CHF', name: 'Swiss Franc', decimals: 2, decimalSeparator: '.', groupSeparator: "'", isDefault: false },
] as const

export interface ResetResult {
  currencies: number
  bills: number
  resetAt: string
}

/** Deletes every bill and currency and adds the seed currencies again, all in one transaction. */
export async function resetTestData(db: D1Database): Promise<ResetResult> {
  const insert = db.prepare(
    'INSERT INTO currencies (code, name, decimals, decimal_separator, group_separator, enabled, is_default) VALUES (?, ?, ?, ?, ?, 1, ?)',
  )
  await query(() =>
    db.batch([
      db.prepare('DELETE FROM bills'),
      db.prepare('DELETE FROM currencies'),
      ...SEED_CURRENCIES.map((c) => insert.bind(c.code, c.name, c.decimals, c.decimalSeparator, c.groupSeparator, c.isDefault ? 1 : 0)),
    ]),
  )
  const counts = await query(() =>
    db
      .prepare('SELECT (SELECT COUNT(*) FROM currencies) AS currencies, (SELECT COUNT(*) FROM bills) AS bills')
      .first<{ currencies: number; bills: number }>(),
  )
  return { currencies: counts?.currencies ?? 0, bills: counts?.bills ?? 0, resetAt: new Date().toISOString() }
}
