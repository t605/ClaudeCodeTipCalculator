// The currency list. The site starts with its own eight currencies (src/money.ts) and, when the
// Tip Calculator API answers, switches to the API's list: a currency the admin adds there (for
// example SEK) appears in the selects, one switched off disappears. Pure helpers here; the React
// hook is in useCurrencyList.ts.

import { API_URL, getJson } from './api'
import { CURRENCIES, DEFAULT_CURRENCY, MONEY_FORMATS, type MoneyFormat } from './money'

export interface CurrencyOption {
  code: string
  format: MoneyFormat
}

export type CurrencySource = 'api' | 'built-in'

export const BUILT_IN_CURRENCIES: CurrencyOption[] = CURRENCIES.map((code) => ({ code, format: MONEY_FORMATS[code] }))

export const CURRENCIES_URL = `${API_URL}/currencies?enabled=true`

const CODE = /^[A-Z]{3}$/
const BUILT_IN_ORDER: readonly string[] = CURRENCIES

/**
 * Reads the API's answer { items: [{ code, decimals, decimalSeparator, groupSeparator, enabled }] }.
 * Keeps switched-on currencies with a sound format, the site's own eight first in their usual
 * order, then the others by code. Returns null when nothing usable is left.
 */
export function parseCurrencyList(raw: unknown): CurrencyOption[] | null {
  const items = (raw as { items?: unknown } | null)?.items
  if (!Array.isArray(items)) return null
  const list: CurrencyOption[] = []
  for (const item of items) {
    if (!item || typeof item !== 'object') continue
    const c = item as Record<string, unknown>
    if (c.enabled === false || typeof c.code !== 'string' || !CODE.test(c.code)) continue
    const decimals = c.decimals
    const decimal = c.decimalSeparator
    const group = c.groupSeparator
    if (typeof decimals !== 'number' || !Number.isInteger(decimals) || decimals < 0 || decimals > 3) continue
    if (typeof decimal !== 'string' || decimal.length !== 1 || typeof group !== 'string' || group.length > 1 || group === decimal) continue
    if (list.some((o) => o.code === c.code)) continue
    list.push({ code: c.code, format: { decimal, group, decimals } })
  }
  if (list.length === 0) return null
  const rank = (code: string) => {
    const i = BUILT_IN_ORDER.indexOf(code)
    return i === -1 ? BUILT_IN_ORDER.length : i
  }
  return list.sort((a, b) => rank(a.code) - rank(b.code) || a.code.localeCompare(b.code))
}

/** Downloads the API's currency list. Throws with a plain message on any problem. */
export async function fetchCurrencyList(fetchImpl: typeof fetch = fetch): Promise<CurrencyOption[]> {
  const list = parseCurrencyList(await getJson(CURRENCIES_URL, fetchImpl, 'The Tip Calculator API'))
  if (!list) throw new Error('The Tip Calculator API sent no usable currencies.')
  return list
}

/** The API's list, or the site's own eight when the API does not answer. Never fails. */
export async function loadCurrencyList(fetchImpl: typeof fetch = fetch): Promise<{ currencies: CurrencyOption[]; source: CurrencySource }> {
  try {
    return { currencies: await fetchCurrencyList(fetchImpl), source: 'api' }
  } catch {
    return { currencies: BUILT_IN_CURRENCIES, source: 'built-in' }
  }
}

/** The format of a currency in the list; the site's own table, then the USD way, if it is missing. */
export function formatOf(code: string, list: CurrencyOption[]): MoneyFormat {
  return list.find((c) => c.code === code)?.format ?? MONEY_FORMATS[code as keyof typeof MONEY_FORMATS] ?? MONEY_FORMATS[DEFAULT_CURRENCY]
}

/** The currency to show after the list changed: the same one if it is still there, else USD, else the first. */
export function keepOrDefault(code: string, list: CurrencyOption[]): string {
  if (list.some((c) => c.code === code)) return code
  if (list.some((c) => c.code === DEFAULT_CURRENCY)) return DEFAULT_CURRENCY
  return list[0]?.code ?? DEFAULT_CURRENCY
}
