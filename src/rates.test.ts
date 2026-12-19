import { describe, expect, it } from 'vitest'
import {
  apiRatesUrl,
  convert,
  coversAll,
  formatRate,
  isFreshToday,
  loadCachedRates,
  loadRates,
  parseApiRatesResponse,
  parseRatesResponse,
  RATES_STORAGE_KEY,
  RATES_URL,
  rateBetween,
  saveCachedRates,
  todayISO,
  type Rates,
} from './rates'
import { MONEY_FORMATS } from './money'
import sampleFile from '../test-data/frankfurter-rates.json'
import apiSampleFile from '../test-data/api-rates.json'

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

/** Answers the API and Frankfurter differently, and remembers which addresses were asked. */
function routedFetch(api: { ok: boolean; body?: unknown } | 'down', frankfurter: { ok: boolean; body?: unknown } | 'down') {
  const asked: string[] = []
  const impl = (async (url: string) => {
    asked.push(url)
    const answer = url.includes('frankfurter') ? frankfurter : api
    if (answer === 'down') throw new TypeError('Failed to fetch')
    return { ok: answer.ok, status: answer.ok ? 200 : 503, json: async () => answer.body }
  }) as unknown as typeof fetch
  return { impl, asked }
}

const API_SAMPLE = {
  base: 'USD',
  rates: [
    { quote: 'CHF', rate: 0.88, date: '2026-12-11' },
    { quote: 'CZK', rate: 23.9, date: '2026-12-11' },
    { quote: 'EUR', rate: 0.95, date: '2026-12-11' },
    { quote: 'GBP', rate: 0.8, date: '2026-12-11' },
    { quote: 'HUF', rate: 390, date: '2026-12-11' },
    { quote: 'ILS', rate: 3.6, date: '2026-12-10' },
    { quote: 'PLN', rate: 4.07, date: '2026-12-11' },
  ],
}

const failingFetch = (async () => {
  throw new TypeError('Failed to fetch')
}) as unknown as typeof fetch

const DAY = new Date(2026, 11, 14, 9, 0)
const NEXT_DAY = new Date(2026, 11, 15, 9, 0)

describe('request addresses', () => {
  it('asks Frankfurter for every currency except the euro', () => {
    expect(RATES_URL).toBe('https://api.frankfurter.dev/v2/rates?base=EUR&quotes=USD,GBP,ILS,PLN,CZK,HUF,CHF')
  })
  it('asks the API from USD for every other listed currency, a new one included', () => {
    expect(apiRatesUrl(['USD', 'EUR', 'ILS', 'SEK'])).toBe('https://tip-calculator-api.yeruhi.workers.dev/v1/rates?base=USD&quotes=EUR,ILS,SEK')
  })
})

describe('parseRatesResponse', () => {
  it('reads every currency and keeps the oldest date', () => {
    expect(RATES.per.EUR).toBe(1)
    expect(RATES.per.ILS).toBe(3.78)
    expect(RATES.source).toBe('frankfurter')
    expect(RATES.date).toBe('2026-12-10')
  })
  it('rejects answers with a missing currency or bad numbers', () => {
    expect(parseRatesResponse(SAMPLE.slice(1))).toBeNull()
    expect(parseRatesResponse(SAMPLE.map((r) => (r.quote === 'USD' ? { ...r, rate: -1 } : r)))).toBeNull()
    expect(parseRatesResponse({})).toBeNull()
    expect(parseRatesResponse(null)).toBeNull()
  })
})

describe('parseApiRatesResponse', () => {
  const codes = ['USD', 'EUR', 'GBP', 'ILS', 'PLN', 'CZK', 'HUF', 'CHF']
  it('reads the API answer from its base and keeps the oldest date', () => {
    const rates = parseApiRatesResponse(API_SAMPLE, codes)!
    expect(rates.base).toBe('USD')
    expect(rates.per.USD).toBe(1)
    expect(rates.per.ILS).toBe(3.6)
    expect(rates.date).toBe('2026-12-10')
    expect(rates.source).toBe('api')
  })
  it('rejects an answer that misses a listed currency', () => {
    expect(parseApiRatesResponse(API_SAMPLE, [...codes, 'SEK'])).toBeNull()
    expect(parseApiRatesResponse({ ...API_SAMPLE, rates: API_SAMPLE.rates.slice(1) }, codes)).toBeNull()
    expect(parseApiRatesResponse({ code: 'UPSTREAM_UNAVAILABLE' }, codes)).toBeNull()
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
    expect(formatRate(3.6, MONEY_FORMATS.ILS)).toBe('3.6000')
    expect(formatRate(4.0667, MONEY_FORMATS.PLN)).toBe('4,0667')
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
  it('ignores damaged saved data and the old format', () => {
    expect(loadCachedRates(memoryStorage({ [RATES_STORAGE_KEY]: 'not json' }))).toBeNull()
    expect(loadCachedRates(memoryStorage({ [RATES_STORAGE_KEY]: '{"fetchedOn":"x"}' }))).toBeNull()
    const old = { fetchedOn: '2026-12-14', rates: { perEuro: { EUR: 1, USD: 1.05 }, date: '2026-12-11' } }
    expect(loadCachedRates(memoryStorage({ [RATES_STORAGE_KEY]: JSON.stringify(old) }))).toBeNull()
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
    expect(state.rates?.per.USD).toBe(1.05)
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

describe('loadRates: the API first, then Frankfurter', () => {
  it('takes the rates from the API when it answers, without asking Frankfurter', async () => {
    const { impl, asked } = routedFetch({ ok: true, body: API_SAMPLE }, 'down')
    const state = await loadRates(impl, DAY, memoryStorage())
    expect(state.status).toBe('ready')
    expect(state.rates?.source).toBe('api')
    expect(rateBetween('USD', 'ILS', state.rates!)).toBe(3.6)
    expect(asked).toHaveLength(1)
    expect(asked[0]).toContain('/v1/rates?base=USD')
  })
  it('asks Frankfurter when the API is down', async () => {
    const { impl, asked } = routedFetch('down', { ok: true, body: SAMPLE })
    const state = await loadRates(impl, DAY, memoryStorage())
    expect(state.status).toBe('ready')
    expect(state.rates?.source).toBe('frankfurter')
    expect(asked.map((u) => u.includes('frankfurter'))).toEqual([false, true])
  })
  it('asks Frankfurter when the API answers with an error', async () => {
    const { impl } = routedFetch({ ok: false, body: { code: 'UPSTREAM_UNAVAILABLE' } }, { ok: true, body: SAMPLE })
    expect((await loadRates(impl, DAY, memoryStorage())).rates?.source).toBe('frankfurter')
  })
  it('downloads again when the saved rates miss a currency that was added to the list', async () => {
    const storage = memoryStorage()
    saveCachedRates(RATES, DAY, storage)
    const codes = ['USD', 'EUR', 'GBP', 'ILS', 'PLN', 'CZK', 'HUF', 'CHF', 'SEK']
    expect(coversAll(RATES, codes)).toBe(false)
    const withSek = { ...API_SAMPLE, rates: [...API_SAMPLE.rates, { quote: 'SEK', rate: 10.4, date: '2026-12-11' }] }
    const { impl, asked } = routedFetch({ ok: true, body: withSek }, 'down')
    const state = await loadRates(impl, DAY, storage, codes)
    expect(asked).toHaveLength(1)
    expect(state.rates?.per.SEK).toBe(10.4)
  })
})

describe('test-data/api-rates.json', () => {
  it('is a valid API answer with the same round numbers as the Frankfurter sample', () => {
    const rates = parseApiRatesResponse(apiSampleFile, ['USD', 'EUR', 'GBP', 'ILS', 'PLN', 'CZK', 'HUF', 'CHF', 'SEK'])!
    expect(rates).not.toBeNull()
    expect(formatRate(rateBetween('USD', 'ILS', rates), MONEY_FORMATS.ILS)).toBe('3.2000')
    expect(convert(353.1, 'USD', 'ILS', rates)).toBeCloseTo(1129.92, 6)
  })
})

describe('test-data/frankfurter-rates.json', () => {
  it('is a valid answer and gives the numbers the README promises', () => {
    const rates = parseRatesResponse(sampleFile)!
    expect(rates).not.toBeNull()
    expect(formatRate(rateBetween('USD', 'ILS', rates), MONEY_FORMATS.ILS)).toBe('3.2000')
    expect(convert(353.1, 'USD', 'ILS', rates)).toBeCloseTo(1129.92, 6)
    expect(convert(176.55, 'USD', 'ILS', rates)).toBeCloseTo(564.96, 6)
  })
})
