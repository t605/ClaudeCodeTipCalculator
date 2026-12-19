// The tip calculation shared by POST /v1/calculate and the saved bills: rules, amounts and formats.
import { calculate, MAX_TIP_PERCENT, MIN_PEOPLE, MAX_PEOPLE, type TipResult } from '../../../src/calc'
import { formatAmount, isCurrency, MONEY_FORMATS, type MoneyFormat } from '../../../src/money'
import { findCurrency, moneyFormat } from './currencies'
import type { Issue } from './validate'

export type { TipResult }

/** Amounts are sent rounded to cents; `formatted` shows them the way the site does. */
const round2 = (n: number) => Math.round(n * 100) / 100

export function amounts(result: TipResult, format: MoneyFormat) {
  const rounded = {
    tipAmount: round2(result.tipAmount),
    total: round2(result.total),
    tipPerPerson: round2(result.tipPerPerson),
    totalPerPerson: round2(result.totalPerPerson),
  }
  return {
    ...rounded,
    formatted: {
      tipAmount: formatAmount(result.tipAmount, format),
      total: formatAmount(result.total, format),
      tipPerPerson: formatAmount(result.tipPerPerson, format),
      totalPerPerson: formatAmount(result.totalPerPerson, format),
    },
  }
}

export function scale(result: TipResult, rate: number): TipResult {
  return {
    tipAmount: result.tipAmount * rate,
    total: result.total * rate,
    tipPerPerson: result.tipPerPerson * rate,
    totalPerPerson: result.totalPerPerson * rate,
  }
}

/** The currency's format, or an issue when the currency is unknown or switched off. */
export async function currencyFormat(db: D1Database | undefined, code: string | undefined, field: string, issues: Issue[]): Promise<MoneyFormat | undefined> {
  if (code === undefined) return undefined
  if (db) {
    const currency = await findCurrency(db, code)
    if (!currency) {
      issues.push({ field, code: 'CURRENCY_UNKNOWN', status: 422, message: `${code} is not one of the API's currencies` })
      return undefined
    }
    if (!currency.enabled) {
      issues.push({ field, code: 'CURRENCY_DISABLED', status: 422, message: `${code} is switched off` })
      return undefined
    }
    return moneyFormat(currency)
  }
  if (isCurrency(code)) return MONEY_FORMATS[code]
  issues.push({ field, code: 'CURRENCY_UNKNOWN', status: 422, message: `${code} is not one of the API's currencies` })
  return undefined
}

/** 422 issues for a bill not above 0, a tip outside 0 to 100 and people outside 1 to 5. */
export function checkTipRules(bill: number | undefined, tipPercent: number | undefined, people: number | undefined, issues: Issue[]): void {
  if (bill !== undefined && !(bill > 0)) {
    issues.push({ field: 'bill', code: 'BILL_NOT_POSITIVE', status: 422, message: 'bill must be more than 0' })
  }
  if (tipPercent !== undefined && (tipPercent < 0 || tipPercent > MAX_TIP_PERCENT)) {
    issues.push({ field: 'tipPercent', code: 'TIP_OUT_OF_RANGE', status: 422, message: `tipPercent must be from 0 to ${MAX_TIP_PERCENT}` })
  }
  if (people !== undefined && (people < MIN_PEOPLE || people > MAX_PEOPLE)) {
    issues.push({ field: 'people', code: 'PEOPLE_OUT_OF_RANGE', status: 422, message: `people must be from ${MIN_PEOPLE} to ${MAX_PEOPLE}` })
  }
}

/** The site's calculation for values that already passed checkTipRules. */
export function computeTip(bill: number, tipPercent: number, people: number): TipResult {
  return calculate(String(bill), String(tipPercent), String(people)) as TipResult
}
