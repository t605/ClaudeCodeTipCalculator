import { describe, expect, it } from 'vitest'
import {
  convert,
  formatRate,
  isFreshToday,
  loadCachedRates,
  loadRates,
  parseRatesResponse,
  RATES_STORAGE_KEY,
  RATES_URL,
  rateBetween,
  saveCachedRates,
  todayISO,
  type Rates,
} from './rates'
import sampleFile from '../test-data/frankfurter-rates.json'

/** A Frankfurter-style answer: one row per currency. */
const SAMPLE = [
  { date: '2026-12-11', base: 'EUR', quote: 'USD', rate: 1.05 },
  { date: '2026-12-11', base: 'EUR', quote: 'GBP', rate: 0.84 },
  { date: '2026-12-11', base: 'EUR', quote: 'ILS', rate: 3.78 },
  { date: '2026-12-11', base: 'EUR', quote: 'PLN', rate: 4.27 },
  { date: '2026-12-11', base: 'EUR', quote: 'CZK', rate: 25.1 },
  { date: '2026-12-11', base: 'EUR', quote: 'HUF', rate: 410 },
  { date: '2026-12-10', base: 'EUR', quote: 'CHF', rate: 0.93 },
]

const RATES = parseRatesResponse(SAMPLE) as Rates

/** Minimal in-memory localStorage. */
function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial))
  return {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, String(v)),
  }
}

function fakeFetch(body: unknown, ok = true, status = 200): typeof fetch {
  return (async () => ({ ok, status, json: async () => body })) as unknown as typeof fetch
}

const failingFetch = (async () => {
  throw new TypeError('Failed to fetch')
}) as unknown as typeof fetch

const DAY = new Date(2026, 11, 14, 9, 0)
const NEXT_DAY = new Date(2026, 11, 15, 9, 0)

describe('RATES_URL', () => {
  it('asks Frankfurter for every currency except the euro', () => {
    expect(RATES_URL).toBe('https://api.frankfurter.dev/v2/rates?base=EUR&quotes=USD,GBP,ILS,PLN,CZK,HUF,CHF')
  })
})

describe('parseRatesResponse', () => {
  it('reads every currency and keeps the oldest date', () => {
    expect(RATES.perEuro.EUR).toBe(1)
    expect(RATES.perEuro.ILS).toBe(3.78)
    expect(RATES.date).toBe('2026-12-10')
  })
  it('rejects answers with a missing currency or bad numbers', () => {
    expect(parseRatesResponse(SAMPLE.slice(1))).toBeNull()
    expect(parseRatesResponse(SAMPLE.map((r) => (r.quote === 'USD' ? { ...r, rate: -1 } : r)))).toBeNull()
    expect(parseRatesResponse({})).toBeNull()
    expect(parseRatesResponse(null)).toBeNull()
  })
})

describe('convert and rateBetween', () => {
  it('converts through the euro', () => {
    expect(rateBetween('USD', 'ILS', RATES)).toBeCloseTo(3.6, 10)
    expect(convert(105, 'USD', 'EUR', RATES)).toBeCloseTo(100, 10)
    expect(convert(100, 'EUR', 'HUF', RATES)).toBeCloseTo(41000, 10)
  })
  it('returns the same amount for the same currency', () => {
    expect(convert(42, 'PLN', 'PLN', RATES)).toBe(42)
  })
  it('writes a rate with four decimals and the target separator', () => {
    expect(formatRate(3.6, 'ILS')).toBe('3.6000')
    expect(formatRate(4.0667, 'PLN')).toBe('4,0667')
  })
})

describe('saved rates', () => {
  it('saves and loads them, and knows whether they are from today', () => {
    const storage = memoryStorage()
    saveCachedRates(RATES, DAY, storage)
    const cached = loadCachedRates(storage)
    expect(cached?.rates).toEqual(RATES)
    expect(cached?.fetchedOn).toBe(todayISO(DAY))
    expect(isFreshToday(cached, DAY)).toBe(true)
    expect(isFreshToday(cached, NEXT_DAY)).toBe(false)
  })
  it('ignores damaged saved data', () => {
    expect(loadCachedRates(memoryStorage({ [RATES_STORAGE_KEY]: 'not json' }))).toBeNull()
    expect(loadCachedRates(memoryStorage({ [RATES_STORAGE_KEY]: '{"fetchedOn":"x"}' }))).toBeNull()
  })
})

describe('loadRates', () => {
  it('uses today\'s saved rates without asking the network', async () => {
    const storage = memoryStorage()
    saveCachedRates(RATES, DAY, storage)
    const state = await loadRates(failingFetch, DAY, storage)
    expect(state.status).toBe('ready')
  })
  it('downloads and saves rates when there are none from today', async () => {
    const storage = memoryStorage()
    const state = await loadRates(fakeFetch(SAMPLE), DAY, storage)
    expect(state.status).toBe('ready')
    expect(state.rates?.perEuro.USD).toBe(1.05)
    expect(isFreshToday(loadCachedRates(storage), DAY)).toBe(true)
  })
  it('falls back to older saved rates when offline', async () => {
    const storage = memoryStorage()
    saveCachedRates(RATES, DAY, storage)
    const state = await loadRates(failingFetch, NEXT_DAY, storage)
    expect(state.status).toBe('saved')
    expect(state.rates?.date).toBe('2026-12-10')
  })
  it('reports an error when offline with nothing saved', async () => {
    const state = await loadRates(failingFetch, DAY, memoryStorage())
    expect(state.status).toBe('error')
    expect(state.rates).toBeNull()
    expect(state.error).toBe('The exchange-rate service could not be reached.')
  })
  it('reports an error for a server error or an unusable answer', async () => {
    expect((await loadRates(fakeFetch({}, false, 503), DAY, memoryStorage())).error).toContain('503')
    expect((await loadRates(fakeFetch([]), DAY, memoryStorage())).error).toBe(
      'The exchange-rate service sent no usable rates.',
    )
  })
})

describe('test-data/frankfurter-rates.json', () => {
  it('is a valid answer and gives the numbers the README promises', () => {
    const rates = parseRatesResponse(sampleFile)!
    expect(rates).not.toBeNull()
    expect(formatRate(rateBetween('USD', 'ILS', rates), 'ILS')).toBe('3.2000')
    expect(convert(353.1, 'USD', 'ILS', rates)).toBeCloseTo(1129.92, 6)
    expect(convert(176.55, 'USD', 'ILS', rates)).toBeCloseTo(564.96, 6)
  })
})
