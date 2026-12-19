// The Tip Calculator API. Routes live under /v1.
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { requestId } from 'hono/request-id'
import { methodNotAllowed } from 'hono/method-not-allowed'
import pkg from '../package.json'
import type { AppEnv } from './env'
import { ApiError, problem, problemFromError } from './lib/errors'
import { calculateRoutes } from './routes/calculate'

export const API_VERSION: string = pkg.version

/** Sites that may call the API from a browser: the live site and the local dev server. */
export const ALLOWED_ORIGINS = ['https://t605.github.io', 'http://localhost:5173']

export function createApp() {
  const app = new Hono<AppEnv>()

  app.use(requestId())
  app.use(
    cors({
      origin: ALLOWED_ORIGINS,
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization'],
      exposeHeaders: ['Location', 'X-Request-Id'],
      maxAge: 600,
    }),
  )
  // A known path with an unsupported method gets 405 and an Allow header instead of 404.
  app.use(
    methodNotAllowed({
      app,
      onMethodNotAllowed: (c, methods) =>
        problem(c, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed', `${c.req.method} is not supported here`, undefined, {
          Allow: methods.join(', '),
        }),
    }),
  )

  app.get('/v1/health', (c) => c.json({ status: 'ok', db: 'not-configured' }))

  app.get('/v1/version', (c) => c.json({ version: API_VERSION, commit: c.env?.COMMIT_SHA ?? 'local' }))

  app.route('/', calculateRoutes)

  app.notFound((c) => problem(c, 404, 'ROUTE_NOT_FOUND', 'Not found', `There is no ${new URL(c.req.url).pathname}`))

  app.onError((err, c) => {
    if (err instanceof ApiError) return problemFromError(c, err)
    console.error('Unexpected error', err)
    return problem(c, 500, 'INTERNAL', 'Internal server error', 'Something went wrong on our side')
  })

  return app
}
