// POST /v1/calculate: the same tip calculation as the site, from the shared src/calc.ts and src/money.ts.
import { Hono } from 'hono'
import { calculate, MAX_TIP_PERCENT, MIN_PEOPLE, MAX_PEOPLE, type TipResult } from '../../../src/calc'
import { formatMoney, isCurrency, type Currency } from '../../../src/money'
import type { AppEnv } from '../env'
import { readJsonObject } from '../lib/body'
import { fetchRate, DEFAULT_FRANKFURTER_URL } from '../lib/frankfurter'
import { readCurrencyCode, readInteger, readNumber, rejectUnknownFields, throwIfIssues, type Issue } from '../lib/validate'

const FIELDS = ['bill', 'tipPercent', 'people', 'currency', 'convertTo'] as const

/** Amounts are sent rounded to cents; `formatted` shows them the way the site does. */
const round2 = (n: number) => Math.round(n * 100) / 100

function amounts(result: TipResult, currency: Currency) {
  const rounded = {
    tipAmount: round2(result.tipAmount),
    total: round2(result.total),
    tipPerPerson: round2(result.tipPerPerson),
    totalPerPerson: round2(result.totalPerPerson),
  }
  return {
    ...rounded,
    formatted: {
      tipAmount: formatMoney(result.tipAmount, currency),
      total: formatMoney(result.total, currency),
      tipPerPerson: formatMoney(result.tipPerPerson, currency),
      totalPerPerson: formatMoney(result.totalPerPerson, currency),
    },
  }
}

function scale(result: TipResult, rate: number): TipResult {
  return {
    tipAmount: result.tipAmount * rate,
    total: result.total * rate,
    tipPerPerson: result.tipPerPerson * rate,
    totalPerPerson: result.totalPerPerson * rate,
  }
}

function knownCurrency(code: string | undefined, field: string, issues: Issue[]): Currency | undefined {
  if (code === undefined) return undefined
  if (isCurrency(code)) return code
  issues.push({ field, code: 'CURRENCY_UNKNOWN', status: 422, message: `${code} is not one of the API's currencies` })
  return undefined
}

export const calculateRoutes = new Hono<AppEnv>()

calculateRoutes.post('/v1/calculate', async (c) => {
  const body = await readJsonObject(c)
  const issues: Issue[] = []

  rejectUnknownFields(body, FIELDS, issues)
  const bill = readNumber(body, 'bill', issues)
  const tipPercent = readNumber(body, 'tipPercent', issues)
  const people = readInteger(body, 'people', issues)
  const currencyCode = readCurrencyCode(body, 'currency', issues)
  const convertToCode = readCurrencyCode(body, 'convertTo', issues, false)

  if (bill !== undefined && !(bill > 0)) {
    issues.push({ field: 'bill', code: 'BILL_NOT_POSITIVE', status: 422, message: 'bill must be more than 0' })
  }
  if (tipPercent !== undefined && (tipPercent < 0 || tipPercent > MAX_TIP_PERCENT)) {
    issues.push({ field: 'tipPercent', code: 'TIP_OUT_OF_RANGE', status: 422, message: `tipPercent must be from 0 to ${MAX_TIP_PERCENT}` })
  }
  if (people !== undefined && (people < MIN_PEOPLE || people > MAX_PEOPLE)) {
    issues.push({ field: 'people', code: 'PEOPLE_OUT_OF_RANGE', status: 422, message: `people must be from ${MIN_PEOPLE} to ${MAX_PEOPLE}` })
  }
  const currency = knownCurrency(currencyCode, 'currency', issues)
  const convertTo = knownCurrency(convertToCode, 'convertTo', issues)

  throwIfIssues(issues)

  // All checks passed, so these are defined and the shared calculation accepts them.
  const result = calculate(String(bill), String(tipPercent), String(people)) as TipResult

  const answer: Record<string, unknown> = {
    bill,
    tipPercent,
    people,
    currency,
    ...amounts(result, currency as Currency),
  }

  if (convertTo) {
    const { rate, date } = await fetchRate(currency as Currency, convertTo, c.env?.FRANKFURTER_URL || DEFAULT_FRANKFURTER_URL)
    answer.converted = { currency: convertTo, rate, rateDate: date, ...amounts(scale(result, rate), convertTo) }
  }

  return c.json(answer)
})
