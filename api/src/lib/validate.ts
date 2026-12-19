// Field checks shared by the write endpoints. Each check adds a FieldError; the caller decides the
// status: 400 when the request can't be read (missing field, wrong type), 422 when it breaks a rule.
import { ApiError, type ErrorCode, type FieldError } from './errors'

export interface Issue extends FieldError {
  code: ErrorCode
  status: 400 | 422
}

/** Throws one problem+json answer for all issues: 400 beats 422, the first issue gives the code. */
export function throwIfIssues(issues: Issue[]): void {
  if (issues.length === 0) return
  const readIssues = issues.filter((i) => i.status === 400)
  const shown = readIssues.length > 0 ? readIssues : issues
  const first = shown[0]
  const title = first.status === 400 ? 'Bad request' : 'Unprocessable request'
  throw new ApiError(
    first.status,
    first.code,
    title,
    first.message,
    shown.map(({ field, message }) => ({ field, message })),
  )
}

/** 400 FIELD_NOT_ALLOWED for every key that is not in the list. */
export function rejectUnknownFields(body: Record<string, unknown>, allowed: readonly string[], issues: Issue[]): void {
  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) {
      issues.push({ field: key, code: 'FIELD_NOT_ALLOWED', status: 400, message: `${key} may not be sent` })
    }
  }
}

/** A JSON number. Strings like "12" are refused, so the type rule is the same for every client. */
export function readNumber(body: Record<string, unknown>, field: string, issues: Issue[], required = true): number | undefined {
  const value = body[field]
  if (value === undefined || value === null) {
    if (required) issues.push({ field, code: 'FIELD_REQUIRED', status: 400, message: `${field} is required` })
    return undefined
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    issues.push({ field, code: 'FIELD_TYPE', status: 400, message: `${field} must be a number` })
    return undefined
  }
  return value
}

export function readInteger(body: Record<string, unknown>, field: string, issues: Issue[], required = true): number | undefined {
  const value = readNumber(body, field, issues, required)
  if (value !== undefined && !Number.isInteger(value)) {
    issues.push({ field, code: 'FIELD_TYPE', status: 400, message: `${field} must be a whole number` })
    return undefined
  }
  return value
}

export const CURRENCY_CODE = /^[A-Z]{3}$/

/** A currency code: 3 capital letters. Whether the currency is known is checked by the caller. */
export function readCurrencyCode(body: Record<string, unknown>, field: string, issues: Issue[], required = true): string | undefined {
  const value = body[field]
  if (value === undefined || value === null) {
    if (required) issues.push({ field, code: 'FIELD_REQUIRED', status: 400, message: `${field} is required` })
    return undefined
  }
  if (typeof value !== 'string') {
    issues.push({ field, code: 'FIELD_TYPE', status: 400, message: `${field} must be a string` })
    return undefined
  }
  if (!CURRENCY_CODE.test(value)) {
    issues.push({ field, code: 'CODE_FORMAT', status: 400, message: `${field} must be 3 capital letters, for example USD` })
    return undefined
  }
  return value
}
