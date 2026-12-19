// Exchange rates and currency names from Frankfurter, the same service the site uses.
import { ApiError } from './errors'

export const DEFAULT_FRANKFURTER_URL = 'https://api.frankfurter.dev/v2'

export interface Rate {
  rate: number
  date: string
}

/** One quote's rate. Frankfurter can give each quote its own date (the last day it published). */
export interface QuoteRate extends Rate {
  quote: string
}

/** Rates are kept for 1 hour, so Frankfurter gets at most one call per pair an hour from each Worker copy. */
export const RATE_CACHE_SECONDS = 3600
const cache = new Map<string, { rate: Rate; expires: number }>()

/** Empties the rate cache (tests). */
export function clearRateCache(): void {
  cache.clear()
}

const today = () => new Date().toISOString().slice(0, 10)

/**
 * 1 `base` in each quote, in the order given. Rates still in the cache are not asked for again;
 * the missing ones come from one Frankfurter call. `cached` is true when no call was needed.
 * 503 UPSTREAM_UNAVAILABLE when Frankfurter does not answer as expected.
 */
export async function fetchRates(
  base: string,
  quotes: string[],
  baseUrl = DEFAULT_FRANKFURTER_URL,
  now = Date.now(),
): Promise<{ rates: QuoteRate[]; cached: boolean }> {
  const key = (quote: string) => `${baseUrl}|${base}|${quote}`
  const unique = [...new Set(quotes)]
  const found = new Map<string, Rate>()
  for (const quote of unique) {
    if (quote === base) {
      found.set(quote, { rate: 1, date: today() })
      continue
    }
    const hit = cache.get(key(quote))
    if (hit && hit.expires > now) found.set(quote, hit.rate)
  }
  const missing = unique.filter((q) => !found.has(q))
  if (missing.length > 0) {
    const url = `${baseUrl}/rates?base=${encodeURIComponent(base)}&quotes=${missing.map(encodeURIComponent).join(',')}`
    let rows: unknown
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json' } })
      if (!res.ok) throw new Error(`Frankfurter answered ${res.status}`)
      rows = await res.json()
    } catch (err) {
      console.error('Frankfurter request failed', err)
      throw unavailable()
    }
    if (!Array.isArray(rows)) throw unavailable()
    for (const quote of missing) {
      const row = rows.find((r) => r && r.quote === quote)
      if (!row || typeof row.rate !== 'number' || !(row.rate > 0) || typeof row.date !== 'string') throw unavailable()
      const rate = { rate: row.rate, date: row.date }
      found.set(quote, rate)
      cache.set(key(quote), { rate, expires: now + RATE_CACHE_SECONDS * 1000 })
    }
  }
  return { rates: quotes.map((quote) => ({ quote, ...(found.get(quote) as Rate) })), cached: missing.length === 0 }
}

/** 1 `base` in `quote`, through the same 1-hour cache. */
export async function fetchRate(base: string, quote: string, baseUrl = DEFAULT_FRANKFURTER_URL): Promise<Rate> {
  const { rates } = await fetchRates(base, [quote], baseUrl)
  return { rate: rates[0].rate, date: rates[0].date }
}

function unavailable(): ApiError {
  return new ApiError(503, 'UPSTREAM_UNAVAILABLE', 'Service unavailable', 'The exchange-rate service does not answer, try again later')
}

/** The currency's English name from Frankfurter, or null when Frankfurter does not know the code. */
export async function fetchCurrencyName(code: string, baseUrl = DEFAULT_FRANKFURTER_URL): Promise<string | null> {
  let res: Response
  try {
    res = await fetch(`${baseUrl}/currency/${encodeURIComponent(code.toLowerCase())}`, { headers: { Accept: 'application/json' } })
  } catch (err) {
    console.error('Frankfurter request failed', err)
    throw unavailable()
  }
  // 404 or 422: Frankfurter does not know this code.
  if (res.status >= 400 && res.status < 500) return null
  if (!res.ok) throw unavailable()
  let body: unknown
  try {
    body = await res.json()
  } catch {
    throw unavailable()
  }
  const name = (body as { name?: unknown } | null)?.name
  return typeof name === 'string' && name.trim() !== '' ? name.trim() : code
}
