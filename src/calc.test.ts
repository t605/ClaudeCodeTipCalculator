import { describe, expect, it } from 'vitest'
import {
  calculate,
  isShareCancel,
  parseNumber,
  parsePeople,
  PEOPLE_ERROR,
  peopleError,
  sanitizeDecimal,
  TIP_ERROR,
  tipError,
} from './calc'
import { formatMoney } from './money'

describe('parseNumber', () => {
  it('accepts comma and dot decimals', () => {
    expect(parseNumber('321,50')).toBe(321.5)
    expect(parseNumber('321.50')).toBe(321.5)
  })
  it('returns 0 for empty, invalid or negative input', () => {
    expect(parseNumber('')).toBe(0)
    expect(parseNumber('abc')).toBe(0)
    expect(parseNumber('-5')).toBe(0)
  })
})

describe('sanitizeDecimal', () => {
  it('drops invalid characters and extra separators', () => {
    expect(sanitizeDecimal('1a2,3.4')).toBe('12,34')
    expect(sanitizeDecimal('-7')).toBe('7')
  })
})

describe('calculate', () => {
  it('matches the screenshot example', () => {
    const r = calculate('321,00', '10', '1')!
    expect(formatMoney(r.tipAmount, 'USD')).toBe('32.10')
    expect(formatMoney(r.total, 'USD')).toBe('353.10')
  })
  it('matches the split screenshot example (2 people)', () => {
    const r = calculate('321,00', '10', '2')!
    expect(formatMoney(r.tipPerPerson, 'USD')).toBe('16.05')
    expect(formatMoney(r.totalPerPerson, 'USD')).toBe('176.55')
  })
  it('treats an empty number of people as one', () => {
    expect(calculate('100', '0', '')!.totalPerPerson).toBe(100)
  })
  it('shows zeros for the starting state (bill, tip and people all empty)', () => {
    const r = calculate('', '', '')!
    for (const value of [r.tipAmount, r.total, r.tipPerPerson, r.totalPerPerson]) {
      expect(formatMoney(value, 'USD')).toBe('0.00')
    }
  })
  it('treats an empty tip as 0%', () => {
    expect(calculate('100', '', '1')!.total).toBe(100)
  })
  it('accepts the boundaries: 0% and 100%, 1 and 5 people', () => {
    expect(calculate('100', '0', '1')!.total).toBe(100)
    expect(calculate('100', '100', '5')!.totalPerPerson).toBe(40)
  })
  it('returns null when the tip or the number of people is out of range', () => {
    expect(calculate('100', '100,01', '2')).toBeNull()
    expect(calculate('100', '10', '6')).toBeNull()
    expect(calculate('100', '10', '0')).toBeNull()
  })
})

describe('tipError', () => {
  it('allows 0 to 100%', () => {
    expect(tipError('')).toBeNull()
    expect(tipError('0')).toBeNull()
    expect(tipError('100')).toBeNull()
    expect(tipError('12,5')).toBeNull()
  })
  it('rejects more than 100%', () => {
    expect(tipError('100.5')).toBe(TIP_ERROR)
    expect(tipError('900')).toBe(TIP_ERROR)
  })
})

describe('peopleError', () => {
  it('allows empty and 1 to 5', () => {
    expect(peopleError('')).toBeNull()
    for (const n of ['1', '2', '3', '4', '5']) expect(peopleError(n)).toBeNull()
  })
  it('rejects 0 and more than 5', () => {
    expect(peopleError('0')).toBe(PEOPLE_ERROR)
    expect(peopleError('6')).toBe(PEOPLE_ERROR)
    expect(peopleError('99')).toBe(PEOPLE_ERROR)
  })
})

describe('parsePeople', () => {
  it('reads a whole number and counts empty or invalid as one', () => {
    expect(parsePeople('4')).toBe(4)
    expect(parsePeople('')).toBe(1)
    expect(parsePeople('abc')).toBe(1)
  })
})

describe('isShareCancel', () => {
  it('is true only for an AbortError', () => {
    expect(isShareCancel(new DOMException('cancelled', 'AbortError'))).toBe(true)
    expect(isShareCancel(new Error('boom'))).toBe(false)
    expect(isShareCancel(undefined)).toBe(false)
  })
})
