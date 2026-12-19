// The Tip Calculator API. Routes live under /v1.
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { requestId } from 'hono/request-id'
import { methodNotAllowed } from 'hono/method-not-allowed'
import pkg from '../package.json'
import type { AppEnv } from './env'
import { ApiError, problem, problemFromError } from './lib/errors'
import { calculateRoutes } from './routes/calculate'
import { currencyRoutes } from './routes/currencies'
import { authRoutes } from './routes/auth'
import { billRoutes } from './routes/bills'
import { docsRoutes } from './routes/docs'
import { rateRoutes } from './routes/rates'
import { adminRoutes } from './routes/admin'
import { databaseAnswers } from './lib/currencies'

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
      exposeHeaders: ['Location', 'X-Request-Id', 'X-Cache'],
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

  // db: ok when the database answers, not-configured when the Worker has none bound.
  app.get('/v1/health', async (c) => {
    const db = c.env?.DB
    if (!db) return c.json({ status: 'ok', db: 'not-configured' })
    if (await databaseAnswers(db)) return c.json({ status: 'ok', db: 'ok' })
    return problem(c, 503, 'DB_UNAVAILABLE', 'Service unavailable', 'The database does not answer')
  })

  app.get('/v1/version', (c) => c.json({ version: API_VERSION, commit: c.env?.COMMIT_SHA ?? 'local' }))

  app.route('/', calculateRoutes)
  app.route('/', currencyRoutes)
  app.route('/', authRoutes)
  app.route('/', billRoutes)
  app.route('/', rateRoutes)
  app.route('/', adminRoutes)
  app.route('/', docsRoutes)

  app.notFound((c) => problem(c, 404, 'ROUTE_NOT_FOUND', 'Not found', `There is no ${new URL(c.req.url).pathname}`))

  app.onError((err, c) => {
    if (err instanceof ApiError) return problemFromError(c, err)
    console.error('Unexpected error', err)
    return problem(c, 500, 'INTERNAL', 'Internal server error', 'Something went wrong on our side')
  })

  return app
}
