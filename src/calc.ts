// Pure calculation and validation helpers, kept separate from the UI so they can be unit-tested.

/** Accepts "321,00" or "321.00"; returns 0 for empty/invalid/negative input. */
export function parseNumber(value: string): number {
  const n = parseFloat(value.replace(',', '.'))
  return Number.isFinite(n) && n > 0 ? n : 0
}

/** Keeps only digits and one decimal separator (comma or dot). */
export function sanitizeDecimal(value: string): string {
  const cleaned = value.replace(/[^\d.,]/g, '')
  const i = cleaned.search(/[.,]/)
  if (i === -1) return cleaned
  return cleaned.slice(0, i + 1) + cleaned.slice(i + 1).replace(/[.,]/g, '')
}

export const MAX_TIP_PERCENT = 100
export const MIN_PEOPLE = 1
export const MAX_PEOPLE = 5

export const TIP_ERROR = `Tip must be from 0 to ${MAX_TIP_PERCENT}%`
export const PEOPLE_ERROR = `Number of people must be from ${MIN_PEOPLE} to ${MAX_PEOPLE}`

/** An empty tip counts as 0%. Anything above MAX_TIP_PERCENT is an error. */
export function tipError(tipPercent: string): string | null {
  return parseNumber(tipPercent) > MAX_TIP_PERCENT ? TIP_ERROR : null
}

/** An empty field counts as one person. 0 or more than MAX_PEOPLE is an error. */
export function peopleError(people: string): string | null {
  if (people.trim() === '') return null
  const n = Number(people)
  return Number.isInteger(n) && n >= MIN_PEOPLE && n <= MAX_PEOPLE ? null : PEOPLE_ERROR
}

/** Whole number of people; empty or invalid counts as 1. Call peopleError first to reject values out of range. */
export function parsePeople(value: string): number {
  const n = parseInt(value, 10)
  return Number.isFinite(n) && n >= MIN_PEOPLE ? n : MIN_PEOPLE
}

export interface TipResult {
  tipAmount: number
  total: number
  tipPerPerson: number
  totalPerPerson: number
}

/** The amounts, or null when the tip or the number of people is out of range. */
export function calculate(bill: string, tipPercent: string, people: string): TipResult | null {
  if (tipError(tipPercent) || peopleError(people)) return null
  const billValue = parseNumber(bill)
  const tipAmount = (billValue * parseNumber(tipPercent)) / 100
  const total = billValue + tipAmount
  const n = parsePeople(people)
  return { tipAmount, total, tipPerPerson: tipAmount / n, totalPerPerson: total / n }
}

/** The system share sheet reports "cancelled by the user" as an AbortError; that is not a failure. */
export function isShareCancel(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError'
}
