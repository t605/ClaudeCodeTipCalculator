// Reads the JSON body of POST, PUT and PATCH requests with the checks every write needs.
import type { Context } from 'hono'
import { ApiError } from './errors'

/** Largest body we accept, in bytes (10 KB). */
export const MAX_BODY_BYTES = 10 * 1024

/**
 * Returns the body as a plain object.
 * 415 if it is not JSON, 413 if it is over 10 KB, 400 if the JSON is broken or is not an object.
 */
export async function readJsonObject(c: Context): Promise<Record<string, unknown>> {
  const contentType = c.req.header('Content-Type') ?? ''
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Unsupported media type', 'Send the body as JSON with Content-Type: application/json')
  }

  const declared = Number(c.req.header('Content-Length'))
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    throw new ApiError(413, 'BODY_TOO_LARGE', 'Body too large', `The body may be at most ${MAX_BODY_BYTES} bytes`)
  }

  const text = await c.req.text()
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
    throw new ApiError(413, 'BODY_TOO_LARGE', 'Body too large', `The body may be at most ${MAX_BODY_BYTES} bytes`)
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new ApiError(400, 'INVALID_JSON', 'Invalid JSON', 'The body is not valid JSON')
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ApiError(400, 'INVALID_JSON', 'Invalid JSON', 'The body must be a JSON object, for example {"bill": 100}')
  }
  return parsed as Record<string, unknown>
}
