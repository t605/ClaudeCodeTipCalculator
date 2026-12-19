// POST /v1/calculate: the same tip calculation as the site, from the shared src/calc.ts and src/money.ts.
// Currencies and how they are written come from the database; without one, from src/money.ts.
import { Hono } from 'hono'
import type { MoneyFormat } from '../../../src/money'
import type { AppEnv } from '../env'
import { readJsonObject } from '../lib/body'
import { fetchRate, DEFAULT_FRANKFURTER_URL } from '../lib/frankfurter'
import { amounts, checkTipRules, computeTip, currencyFormat, scale } from '../lib/tip'
import { readCurrencyCode, readInteger, readNumber, rejectUnknownFields, throwIfIssues, type Issue } from '../lib/validate'

const FIELDS = ['bill', 'tipPercent', 'people', 'currency', 'convertTo'] as const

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
  checkTipRules(bill, tipPercent, people, issues)
  const db = c.env?.DB
  const currencyFmt = await currencyFormat(db, currencyCode, 'currency', issues)
  const convertToFmt = await currencyFormat(db, convertToCode, 'convertTo', issues)

  throwIfIssues(issues)

  const result = computeTip(bill as number, tipPercent as number, people as number)

  const answer: Record<string, unknown> = {
    bill,
    tipPercent,
    people,
    currency: currencyCode,
    ...amounts(result, currencyFmt as MoneyFormat),
  }

  if (convertToCode && convertToFmt) {
    const { rate, date } = await fetchRate(currencyCode as string, convertToCode, c.env?.FRANKFURTER_URL || DEFAULT_FRANKFURTER_URL)
    answer.converted = { currency: convertToCode, rate, rateDate: date, ...amounts(scale(result, rate), convertToFmt) }
  }

  return c.json(answer)
})
