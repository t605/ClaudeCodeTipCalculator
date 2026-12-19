// API documentation: the OpenAPI file and a page that shows it with Swagger UI.
import { Hono } from 'hono'
import type { AppEnv } from '../env'
import spec from '../../openapi.yaml'

/** Swagger UI comes from the jsDelivr CDN, pinned to one version. */
const SWAGGER_UI = 'https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.36.0'

const page = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Tip Calculator API</title>
  <link rel="stylesheet" href="${SWAGGER_UI}/swagger-ui.css">
  <style>body { margin: 0 } .topbar { display: none }</style>
</head>
<body>
  <div id="docs"></div>
  <script src="${SWAGGER_UI}/swagger-ui-bundle.js" crossorigin></script>
  <script>
    window.ui = SwaggerUIBundle({
      url: './openapi.yaml',
      dom_id: '#docs',
      deepLinking: true,
      tryItOutEnabled: false,
      persistAuthorization: false,
    })
  </script>
</body>
</html>`

const CSP = [
  "default-src 'none'",
  `script-src ${SWAGGER_UI.replace(/\/npm.*/, '')} 'unsafe-inline'`,
  `style-src ${SWAGGER_UI.replace(/\/npm.*/, '')} 'unsafe-inline'`,
  "img-src 'self' data: https://cdn.jsdelivr.net",
  "connect-src 'self'",
  "font-src https://cdn.jsdelivr.net",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ')

export const docsRoutes = new Hono<AppEnv>()

docsRoutes.get('/v1/openapi.yaml', (c) => c.body(spec, 200, { 'Content-Type': 'application/yaml; charset=utf-8', 'Cache-Control': 'public, max-age=300' }))

docsRoutes.get('/v1/docs', (c) =>
  c.html(page, 200, { 'Content-Security-Policy': CSP, 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' }),
)
