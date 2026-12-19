import { describe, expect, it } from 'vitest'
import { BUILT_IN_CURRENCIES, CURRENCIES_URL, formatOf, keepOrDefault, loadCurrencyList, parseCurrencyList } from './currencies'
import { formatAmount, MONEY_FORMATS } from './money'
import apiCurrencies from '../test-data/api-currencies.json'

const item = (code: string, extra: Record<string, unknown> = {}) => ({
  code,
  name: code,
  decimals: 2,
  decimalSeparator: ',',
  groupSeparator: ' ',
  enabled: true,
  isDefault: code === 'USD',
  ...extra,
})

function fakeFetch(body: unknown, ok = true): typeof fetch {
  return (async () => ({ ok, status: ok ? 200 : 503, json: async () => body })) as unknown as typeof fetch
}

describe('the site\'s own list', () => {
  it('is the eight currencies of money.ts, USD first', () => {
    expect(BUILT_IN_CURRENCIES.map((c) => c.code)).toEqual(['USD', 'EUR', 'GBP', 'ILS', 'PLN', 'CZK', 'HUF', 'CHF'])
    expect(BUILT_IN_CURRENCIES[0].format).toEqual(MONEY_FORMATS.USD)
  })
  it('asks the API for switched-on currencies only', () => {
    expect(CURRENCIES_URL).toBe('https://tip-calculator-api.yeruhi.workers.dev/v1/currencies?enabled=true')
  })
})

describe('parseCurrencyList', () => {
  it('keeps the site\'s order and puts a new currency after them', () => {
    const list = parseCurrencyList(apiCurrencies)!
    expect(list.map((c) => c.code)).toEqual(['USD', 'EUR', 'GBP', 'ILS', 'PLN', 'CZK', 'HUF', 'CHF', 'SEK'])
    expect(list.find((c) => c.code === 'SEK')!.format).toEqual({ decimal: ',', group: ' ', decimals: 2 })
    expect(formatAmount(1234.5, list.find((c) => c.code === 'SEK')!.format)).toBe('1 234,50')
  })
  it('takes the formats from the API', () => {
    const list = parseCurrencyList({ items: [item('USD', { decimalSeparator: '.', groupSeparator: ',' }), item('HUF', { decimals: 0 })] })!
    expect(list[1].format).toEqual({ decimal: ',', group: ' ', decimals: 0 })
  })
  it('leaves out switched-off currencies and broken rows', () => {
    const list = parseCurrencyList({
      items: [
        item('USD'),
        item('EUR', { enabled: false }),
        item('usd'),
        item('XX'),
        item('GBP', { decimals: 7 }),
        item('ILS', { decimalSeparator: '' }),
        item('PLN', { groupSeparator: ',', decimalSeparator: ',' }),
        item('USD'),
        null,
      ],
    })!
    expect(list.map((c) => c.code)).toEqual(['USD'])
  })
  it('gives null when nothing usable is left', () => {
    expect(parseCurrencyList({ items: [] })).toBeNull()
    expect(parseCurrencyList({ code: 'DB_UNAVAILABLE' })).toBeNull()
    expect(parseCurrencyList(null)).toBeNull()
  })
})

describe('loadCurrencyList', () => {
  it('uses the API list when the API answers', async () => {
    const { currencies, source } = await loadCurrencyList(fakeFetch(apiCurrencies))
    expect(source).toBe('api')
    expect(currencies).toHaveLength(9)
  })
  it('falls back to the site\'s own list when the API is down or answers oddly', async () => {
    const down = (async () => {
      throw new TypeError('Failed to fetch')
    }) as unknown as typeof fetch
    expect(await loadCurrencyList(down)).toEqual({ currencies: BUILT_IN_CURRENCIES, source: 'built-in' })
    expect((await loadCurrencyList(fakeFetch({}, false))).source).toBe('built-in')
    expect((await loadCurrencyList(fakeFetch({ items: [] }))).source).toBe('built-in')
  })
})

describe('formatOf and keepOrDefault', () => {
  const list = parseCurrencyList(apiCurrencies)!
  it('finds a format in the list, and falls back to the site\'s table', () => {
    expect(formatOf('SEK', list).decimal).toBe(',')
    expect(formatOf('CHF', BUILT_IN_CURRENCIES).group).toBe("'")
    expect(formatOf('XYZ', BUILT_IN_CURRENCIES)).toEqual(MONEY_FORMATS.USD)
  })
  it('keeps the chosen currency while it is listed, else USD, else the first', () => {
    expect(keepOrDefault('SEK', list)).toBe('SEK')
    expect(keepOrDefault('SEK', BUILT_IN_CURRENCIES)).toBe('USD')
    expect(keepOrDefault('SEK', [{ code: 'EUR', format: MONEY_FORMATS.EUR }])).toBe('EUR')
  })
})
