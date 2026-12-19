// Documentation: GET /v1/openapi.yaml and GET /v1/docs.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app'

const app = createApp()
const env = { COMMIT_SHA: 'test' }
const specText = readFileSync(join(import.meta.dirname, '..', 'openapi.yaml'), 'utf8')

describe('GET /v1/openapi.yaml', () => {
  it('serves the OpenAPI file as it is in the repository', async () => {
    const res = await app.request('/v1/openapi.yaml', {}, env)
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toContain('application/yaml')
    expect(await res.text()).toBe(specText)
  })

  it('the OpenAPI version matches the API version', async () => {
    const version = (await (await app.request('/v1/version', {}, env)).json()) as { version: string }
    expect(specText).toMatch(new RegExp(`\\n  version: ${version.version.replace(/\./g, '\\.')}\\n`))
  })
})

describe('GET /v1/docs', () => {
  it('serves the Swagger UI page that reads ./openapi.yaml', async () => {
    const res = await app.request('/v1/docs', {}, env)
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toContain('text/html')
    expect(res.headers.get('Content-Security-Policy')).toContain("default-src 'none'")
    const html = await res.text()
    expect(html).toContain('swagger-ui-bundle.js')
    expect(html).toContain("url: './openapi.yaml'")
  })
})

describe('the OpenAPI file covers every route', () => {
  const paths = ['/health', '/version', '/auth/token', '/currencies', '/currencies/{code}', '/bills', '/bills/{id}', '/calculate']
  it.each(paths)('%s', (path) => {
    expect(specText).toContain(`\n  ${path}:\n`)
  })
})
