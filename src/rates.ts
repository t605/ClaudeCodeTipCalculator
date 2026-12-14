// Exchange rates from Frankfurter (https://frankfurter.dev): free, no key, daily ECB rates.
// Same approach as Expense Tracker: ask once for euro -> every other currency and
// convert any pair through the euro. Pure helpers here; the React hook is in useRates.ts.

import { CURRENCIES, type Currency, MONEY_FORMATS } from './money'

const QUOTES = CURRENCIES.filter((c) => c !== 'EUR')

export const RATES_URL = `https://api.frankfurter.dev/v2/rates?base=EUR&quotes=${QUOTES.join(',')}`

export const RATES_STORAGE_KEY = 'tip-calculator:rates'

export interface Rates {
  /** How many units of each currency one euro buys. EUR is always 1. */
  perEuro: Record<Currency, number>
  /** The date the rates are for (YYYY-MM-DD). If they differ, the oldest one. */
  date: string
}

export interface CachedRates {
  rates: Rates
  /** The local day they were downloaded (YYYY-MM-DD). Rates are downloaded at most once a day. */
  fetchedOn: string
}

function isGoodRate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

/** Local date as YYYY-MM-DD. */
export function todayISO(now: Date = new Date()): string {
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${m}-${d}`
}

/**
 * Reads Frankfurter's answer: a list of { date, base, quote, rate }.
 * Returns null for anything unexpected (empty list, missing currency, bad numbers).
 */
export function parseRatesResponse(raw: unknown): Rates | null {
  if (!Array.isArray(raw)) return null
  const perEuro: Partial<Record<Currency, number>> = { EUR: 1 }
  const dates: string[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const r = row as Record<string, unknown>
    if (r.base !== 'EUR' || typeof r.quote !== 'string' || !isGoodRate(r.rate) || !isIsoDate(r.date)) continue
    const quote = r.quote as Currency
    if (!(QUOTES as readonly string[]).includes(quote)) continue
    perEuro[quote] = r.rate
    dates.push(r.date)
  }
  if (!CURRENCIES.every((c) => isGoodRate(perEuro[c]))) return null
  dates.sort()
  return { perEuro: perEuro as Record<Currency, number>, date: dates[0] }
}

/** How many units of `to` one unit of `from` buys (both through the euro). */
export function rateBetween(from: Currency, to: Currency, rates: Rates): number {
  return from === to ? 1 : rates.perEuro[to] / rates.perEuro[from]
}

export function convert(amount: number, from: Currency, to: Currency, rates: Rates): number {
  return amount * rateBetween(from, to, rates)
}

/** A rate written with four decimals and the target currency's decimal separator, e.g. "3,6512". */
export function formatRate(rate: number, to: Currency): string {
  return rate.toFixed(4).replace('.', MONEY_FORMATS[to].decimal)
}

/** Checks saved data from localStorage; returns null when it is missing or damaged. */
export function sanitizeCached(raw: unknown): CachedRates | null {
  if (!raw || typeof raw !== 'object') return null
  const c = raw as Record<string, unknown>
  if (!isIsoDate(c.fetchedOn)) return null
  const r = c.rates as Record<string, unknown> | undefined
  if (!r || typeof r !== 'object' || !isIsoDate(r.date)) return null
  const p = r.perEuro as Record<string, unknown> | undefined
  if (!p || typeof p !== 'object' || !CURRENCIES.every((cur) => isGoodRate(p[cur]))) return null
  const perEuro = Object.fromEntries(CURRENCIES.map((cur) => [cur, p[cur] as number])) as Record<Currency, number>
  return { fetchedOn: c.fetchedOn, rates: { perEuro, date: r.date } }
}

export function loadCachedRates(storage: Storage | undefined = globalThis.localStorage): CachedRates | null {
  try {
    const text = storage?.getItem(RATES_STORAGE_KEY)
    return text ? sanitizeCached(JSON.parse(text)) : null
  } catch {
    return null
  }
}

export function saveCachedRates(
  rates: Rates,
  now: Date = new Date(),
  storage: Storage | undefined = globalThis.localStorage,
): void {
  try {
    const cached: CachedRates = { rates, fetchedOn: todayISO(now) }
    storage?.setItem(RATES_STORAGE_KEY, JSON.stringify(cached))
  } catch {
    // Storage full or blocked: the rates are simply downloaded again next time.
  }
}

/** True when the saved rates were downloaded today, so there is no need to ask again. */
export function isFreshToday(cached: CachedRates | null, now: Date = new Date()): boolean {
  return cached !== null && cached.fetchedOn === todayISO(now)
}

/** Downloads today's rates. Throws with a plain message when the service cannot be reached or answers oddly. */
export async function fetchRates(fetchImpl: typeof fetch = fetch): Promise<Rates> {
  let response: Response
  try {
    response = await fetchImpl(RATES_URL, { headers: { Accept: 'application/json' } })
  } catch {
    throw new Error('The exchange-rate service could not be reached.')
  }
  if (!response.ok) throw new Error(`The exchange-rate service answered with an error (${response.status}).`)
  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new Error('The exchange-rate service sent an answer that could not be read.')
  }
  const rates = parseRatesResponse(body)
  if (!rates) throw new Error('The exchange-rate service sent no usable rates.')
  return rates
}

export type RatesStatus = 'off' | 'loading' | 'ready' | 'saved' | 'error'

export interface RatesState {
  status: RatesStatus
  rates: Rates | null
  /** Plain message for status "error". */
  error: string | null
}

/**
 * Gets rates for the converter: today's saved rates without asking the network;
 * otherwise downloads them; if that fails, falls back to older saved rates (status "saved").
 * Fails with status "error" only when there is nothing to fall back to.
 */
export async function loadRates(
  fetchImpl: typeof fetch = fetch,
  now: Date = new Date(),
  storage: Storage | undefined = globalThis.localStorage,
): Promise<RatesState> {
  const cached = loadCachedRates(storage)
  if (cached && isFreshToday(cached, now)) return { status: 'ready', rates: cached.rates, error: null }
  try {
    const rates = await fetchRates(fetchImpl)
    saveCachedRates(rates, now, storage)
    return { status: 'ready', rates, error: null }
  } catch (e) {
    if (cached) return { status: 'saved', rates: cached.rates, error: null }
    return { status: 'error', rates: null, error: e instanceof Error ? e.message : String(e) }
  }
}
