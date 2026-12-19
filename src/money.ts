// Currencies and how money is written in each of them. Pure and unit-tested.
//
// The format is fixed per currency (not taken from the browser's language), so the
// app shows exactly the same text on every computer and phone. That keeps it
// predictable for web tests.

export const CURRENCIES = ['USD', 'EUR', 'GBP', 'ILS', 'PLN', 'CZK', 'HUF', 'CHF'] as const

export type Currency = (typeof CURRENCIES)[number]

export const DEFAULT_CURRENCY: Currency = 'USD'

export interface MoneyFormat {
  /** Character between whole units and cents. */
  decimal: string
  /** Character between groups of three digits. A plain space, never a no-break space. */
  group: string
  /** Number of digits after the decimal separator. */
  decimals: number
}

export const MONEY_FORMATS: Record<Currency, MoneyFormat> = {
  USD: { decimal: '.', group: ',', decimals: 2 }, // 1,234.50
  EUR: { decimal: ',', group: '.', decimals: 2 }, // 1.234,50
  GBP: { decimal: '.', group: ',', decimals: 2 }, // 1,234.50
  ILS: { decimal: '.', group: ',', decimals: 2 }, // 1,234.50
  PLN: { decimal: ',', group: ' ', decimals: 2 }, // 1 234,50
  CZK: { decimal: ',', group: ' ', decimals: 2 }, // 1 234,50
  HUF: { decimal: ',', group: ' ', decimals: 0 }, // 1 235 (forints are written without decimals)
  CHF: { decimal: '.', group: "'", decimals: 2 }, // 1'234.50
}

export function isCurrency(value: unknown): value is Currency {
  return typeof value === 'string' && (CURRENCIES as readonly string[]).includes(value)
}

/** Writes an amount the way it is usually written for that currency, without the currency code. */
export function formatMoney(value: number, currency: Currency): string {
  return formatAmount(value, MONEY_FORMATS[currency])
}

/** Writes an amount with the given format. The API uses it for currencies kept in its database. */
export function formatAmount(value: number, format: MoneyFormat): string {
  const { decimal, group, decimals } = format
  const safe = Number.isFinite(value) ? Math.abs(value) : 0
  const [whole, fraction] = safe.toFixed(decimals).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, group)
  const sign = value < 0 && Number(safe.toFixed(decimals)) !== 0 ? '-' : ''
  return sign + (fraction ? grouped + decimal + fraction : grouped)
}
