import { describe, expect, it } from 'vitest'
import { CURRENCIES, DEFAULT_CURRENCY, formatAmount, formatMoney, isCurrency } from './money'

describe('formatMoney', () => {
  it('writes each currency in its usual way', () => {
    expect(formatMoney(1234.5, 'USD')).toBe('1,234.50')
    expect(formatMoney(1234.5, 'EUR')).toBe('1.234,50')
    expect(formatMoney(1234.5, 'GBP')).toBe('1,234.50')
    expect(formatMoney(1234.5, 'ILS')).toBe('1,234.50')
    expect(formatMoney(1234.5, 'PLN')).toBe('1 234,50')
    expect(formatMoney(1234.5, 'CZK')).toBe('1 234,50')
    expect(formatMoney(1234.5, 'CHF')).toBe("1'234.50")
  })
  it('writes forints without decimals, rounded', () => {
    expect(formatMoney(1234.5, 'HUF')).toBe('1 235')
    expect(formatMoney(0.4, 'HUF')).toBe('0')
  })
  it('groups large numbers and leaves small ones alone', () => {
    expect(formatMoney(1234567.891, 'USD')).toBe('1,234,567.89')
    expect(formatMoney(999, 'USD')).toBe('999.00')
    expect(formatMoney(0, 'EUR')).toBe('0,00')
  })
  it('shows 0 for a value that is not a number', () => {
    expect(formatMoney(Number.NaN, 'USD')).toBe('0.00')
  })
})

describe('formatAmount', () => {
  it('writes an amount with any format, for currencies the API adds', () => {
    expect(formatAmount(1234.5, { decimal: ',', group: ' ', decimals: 2 })).toBe('1 234,50')
    expect(formatAmount(1234.5, { decimal: '.', group: ',', decimals: 0 })).toBe('1,235')
  })
})

describe('currencies', () => {
  it('has USD as the default and keeps all eight currencies', () => {
    expect(DEFAULT_CURRENCY).toBe('USD')
    expect([...CURRENCIES].sort()).toEqual(['CHF', 'CZK', 'EUR', 'GBP', 'HUF', 'ILS', 'PLN', 'USD'])
  })
  it('recognises only known codes', () => {
    expect(isCurrency('USD')).toBe(true)
    expect(isCurrency('XYZ')).toBe(false)
  })
})
