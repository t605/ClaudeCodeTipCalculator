// One error format for every error answer: RFC 9457 "Problem Details".
// Tests check `status` and `code`; `code` never changes between versions, the wording of `detail` may.
import type { Context } from 'hono'

export const PROBLEM_CONTENT_TYPE = 'application/problem+json'

/** Where the error codes are explained. Used as the `type` field of every error. */
export const ERROR_DOCS_URL = 'https://github.com/t605/TipCalculator/blob/main/api/README.md#error-codes'

export type ErrorCode =
  | 'INVALID_JSON'
  | 'FIELD_REQUIRED'
  | 'FIELD_TYPE'
  | 'FIELD_NOT_ALLOWED'
  | 'CODE_FORMAT'
  | 'TOKEN_MISSING'
  | 'TOKEN_INVALID'
  | 'TOKEN_EXPIRED'
  | 'BAD_CREDENTIALS'
  | 'FORBIDDEN_ROLE'
  | 'ROUTE_NOT_FOUND'
  | 'CURRENCY_NOT_FOUND'
  | 'BILL_NOT_FOUND'
  | 'METHOD_NOT_ALLOWED'
  | 'CURRENCY_EXISTS'
  | 'CURRENCY_IS_DEFAULT'
  | 'CURRENCY_IN_USE'
  | 'BODY_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'TIP_OUT_OF_RANGE'
  | 'PEOPLE_OUT_OF_RANGE'
  | 'BILL_NOT_POSITIVE'
  | 'CURRENCY_UNKNOWN'
  | 'CURRENCY_DISABLED'
  | 'LIMIT_REACHED'
  | 'INTERNAL'
  | 'UPSTREAM_UNAVAILABLE'
  | 'DB_UNAVAILABLE'

export interface FieldError {
  field: string
  message: string
}

export interface Problem {
  type: string
  title: string
  status: number
  detail: string
  code: ErrorCode
  errors?: FieldError[]
  instance: string
  requestId?: string
}

/** Throw this from any handler; the app's error handler turns it into a problem+json answer. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    readonly title: string,
    detail: string,
    readonly errors?: FieldError[],
    readonly headers?: Record<string, string>,
  ) {
    super(detail)
    this.name = 'ApiError'
  }
}

/** Builds the error answer. */
export function problem(
  c: Context,
  status: number,
  code: ErrorCode,
  title: string,
  detail: string,
  errors?: FieldError[],
  headers: Record<string, string> = {},
): Response {
  const body: Problem = {
    type: ERROR_DOCS_URL,
    title,
    status,
    detail,
    code,
    ...(errors && errors.length > 0 ? { errors } : {}),
    instance: new URL(c.req.url).pathname,
    requestId: c.get('requestId'),
  }
  // c.newResponse keeps headers set earlier by middleware (X-Request-Id, CORS).
  return c.newResponse(JSON.stringify(body), status as never, { 'Content-Type': PROBLEM_CONTENT_TYPE, ...headers })
}

export function problemFromError(c: Context, err: ApiError): Response {
  return problem(c, err.status, err.code, err.title, err.message, err.errors, err.headers)
}
