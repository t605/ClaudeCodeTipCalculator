// Exchange rates. First choice: the Tip Calculator API (GET /v1/rates), which takes them from
// Frankfurter and keeps them for an hour. If the API does not answer, the site asks Frankfurter
// (https://frankfurter.dev) itself, as before: free, no key, daily ECB rates. Either way the rates
// are downloaded at most once a day and kept in localStorage. Pure helpers here; the React hook is
// in useRates.ts.

import { API_URL, getJson } from './api'
import { CURRENCIES, DEFAULT_CURRENCY, type MoneyFormat } from './money'

export const FRANKFURTER_URL = 'https://api.frankfurter.dev/v2'

export const RATES_STORAGE_KEY = 'tip-calculator:rates'

/** Where the rates came from: the Tip Calculator API, or Frankfurter directly. */
export type RatesSource = 'api' | 'frankfurter'

export interface Rates {
  /** The currency the rates are counted from. */
  base: string
  /** How many units of each currency one unit of `base` buys. The base itself is 1. */
  per: Record<string, number>
  /** The date the rates are for (YYYY-MM-DD). If they differ, the oldest one. */
  date: string
  source: RatesSource
}

export interface CachedRates {
  rates: Rates
  /** The local day they were downloaded (YYYY-MM-DD). Rates are downloaded at most once a day. */
  fetchedOn: string
}

const ALL_BUILT_IN: readonly string[] = CURRENCIES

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

/** The API counts from USD (its default currency, which can't be switched off), else from the first code. */
export function apiBase(codes: readonly string[]): string {
  return codes.includes(DEFAULT_CURRENCY) ? DEFAULT_CURRENCY : codes[0]
}

/** The API request for every listed currency. */
export function apiRatesUrl(codes: readonly string[]): string {
  const base = apiBase(codes)
  return `${API_URL}/rates?base=${base}&quotes=${codes.filter((c) => c !== base).join(',')}`
}

/** The Frankfurter request: one euro in every other listed currency. */
export function frankfurterRatesUrl(codes: readonly string[]): string {
  return `${FRANKFURTER_URL}/rates?base=EUR&quotes=${codes.filter((c) => c !== 'EUR').join(',')}`
}

/** The Frankfurter request for the site's own eight currencies. */
export const RATES_URL = frankfurterRatesUrl(ALL_BUILT_IN)

/** Puts the rows together; null when a listed currency is missing or a number is bad. */
function collect(base: string, rows: unknown, codes: readonly string[], source: RatesSource): Rates | null {
  if (!Array.isArray(rows)) return null
  const per: Record<string, number> = { [base]: 1 }
  const dates: string[] = []
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const r = row as Record<string, unknown>
    if (typeof r.quote !== 'string' || !isGoodRate(r.rate) || !isIsoDate(r.date)) continue
    if (r.quote === base || !codes.includes(r.quote)) continue
    per[r.quote] = r.rate
    dates.push(r.date)
  }
  if (!codes.every((c) => isGoodRate(per[c])) || dates.length === 0) return null
  dates.sort()
  return { base, per, date: dates[0], source }
}

/** Reads Frankfurter's answer: a list of { date, base, quote, rate } for base EUR. */
export function parseRatesResponse(raw: unknown, codes: readonly string[] = ALL_BUILT_IN): Rates | null {
  if (!Array.isArray(raw) || raw.some((r) => r && typeof r === 'object' && (r as { base?: unknown }).base !== 'EUR')) return null
  return collect('EUR', raw, codes, 'frankfurter')
}

/** Reads the API's answer: { base, rates: [{ quote, rate, date }] }. */
export function parseApiRatesResponse(raw: unknown, codes: readonly string[]): Rates | null {
  const body = raw as { base?: unknown; rates?: unknown } | null
  if (!body || typeof body.base !== 'string' || !codes.includes(body.base)) return null
  return collect(body.base, body.rates, codes, 'api')
}

/** How many units of `to` one unit of `from` buys (both through the base). */
export function rateBetween(from: string, to: string, rates: Rates): number {
  return from === to ? 1 : rates.per[to] / rates.per[from]
}

export function convert(amount: number, from: string, to: string, rates: Rates): number {
  return amount * rateBetween(from, to, rates)
}

/** A rate written with four decimals and the target currency's decimal separator, e.g. "3,6512". */
export function formatRate(rate: number, format: MoneyFormat): string {
  return rate.toFixed(4).replace('.', format.decimal)
}

/** True when the rates have a number for every listed currency. */
export function coversAll(rates: Rates, codes: readonly string[]): boolean {
  return codes.every((c) => isGoodRate(rates.per[c]))
}

/** Checks saved data from localStorage; returns null when it is missing, damaged or in the old format. */
export function sanitizeCached(raw: unknown): CachedRates | null {
  if (!raw || typeof raw !== 'object') return null
  const c = raw as Record<string, unknown>
  if (!isIsoDate(c.fetchedOn)) return null
  const r = c.rates as Record<string, unknown> | undefined
  if (!r || typeof r !== 'object' || !isIsoDate(r.date) || typeof r.base !== 'string') return null
  if (r.source !== 'api' && r.source !== 'frankfurter') return null
  const p = r.per as Record<string, unknown> | undefined
  if (!p || typeof p !== 'object' || Array.isArray(p)) return null
  const entries = Object.entries(p)
  if (entries.length === 0 || !entries.every(([, v]) => isGoodRate(v)) || p[r.base] !== 1) return null
  return { fetchedOn: c.fetchedOn, rates: { base: r.base, per: Object.fromEntries(entries) as Record<string, number>, date: r.date, source: r.source } }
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

/** Today's rates from the Tip Calculator API. Throws with a plain message on any problem. */
export async function fetchApiRates(codes: readonly string[], fetchImpl: typeof fetch = fetch): Promise<Rates> {
  const rates = parseApiRatesResponse(await getJson(apiRatesUrl(codes), fetchImpl, 'The Tip Calculator API'), codes)
  if (!rates) throw new Error('The Tip Calculator API sent no usable rates.')
  return rates
}

/** Today's rates straight from Frankfurter. Throws with a plain message on any problem. */
export async function fetchRates(fetchImpl: typeof fetch = fetch, codes: readonly string[] = ALL_BUILT_IN): Promise<Rates> {
  const rates = parseRatesResponse(await getJson(frankfurterRatesUrl(codes), fetchImpl), codes)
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
 * Gets rates for the converter: today's saved rates without asking the network; otherwise the
 * Tip Calculator API, then Frankfurter directly; if both fail, older saved rates (status "saved").
 * Fails with status "error" only when there is nothing to fall back to.
 */
export async function loadRates(
  fetchImpl: typeof fetch = fetch,
  now: Date = new Date(),
  storage: Storage | undefined = globalThis.localStorage,
  codes: readonly string[] = ALL_BUILT_IN,
): Promise<RatesState> {
  const cached = loadCachedRates(storage)
  const usable = cached && coversAll(cached.rates, codes) ? cached : null
  if (usable && isFreshToday(usable, now)) return { status: 'ready', rates: usable.rates, error: null }
  let rates: Rates
  try {
    rates = await fetchApiRates(codes, fetchImpl)
  } catch {
    try {
      rates = await fetchRates(fetchImpl, codes)
    } catch (e) {
      if (usable) return { status: 'saved', rates: usable.rates, error: null }
      return { status: 'error', rates: null, error: e instanceof Error ? e.message : String(e) }
    }
  }
  saveCachedRates(rates, now, storage)
  return { status: 'ready', rates, error: null }
}
