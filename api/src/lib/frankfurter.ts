// Today's exchange rate from Frankfurter, the same service the site uses.
import { ApiError } from './errors'

export const DEFAULT_FRANKFURTER_URL = 'https://api.frankfurter.dev/v2'

export interface Rate {
  rate: number
  date: string
}

/** 1 `base` in `quote`. 503 UPSTREAM_UNAVAILABLE when Frankfurter does not answer as expected. */
export async function fetchRate(base: string, quote: string, baseUrl = DEFAULT_FRANKFURTER_URL): Promise<Rate> {
  if (base === quote) return { rate: 1, date: new Date().toISOString().slice(0, 10) }
  const url = `${baseUrl}/rates?base=${encodeURIComponent(base)}&quotes=${encodeURIComponent(quote)}`
  let rows: unknown
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json' } })
    if (!res.ok) throw new Error(`Frankfurter answered ${res.status}`)
    rows = await res.json()
  } catch (err) {
    console.error('Frankfurter request failed', err)
    throw unavailable()
  }
  const row = Array.isArray(rows) ? rows.find((r) => r && r.quote === quote) : undefined
  if (!row || typeof row.rate !== 'number' || !(row.rate > 0) || typeof row.date !== 'string') throw unavailable()
  return { rate: row.rate, date: row.date }
}

function unavailable(): ApiError {
  return new ApiError(503, 'UPSTREAM_UNAVAILABLE', 'Service unavailable', 'The exchange-rate service does not answer, try again later')
}
