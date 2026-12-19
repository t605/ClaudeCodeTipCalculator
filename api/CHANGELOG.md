# Changelog - Tip Calculator API

Versions follow [Semantic Versioning](https://semver.org/). The site has its own changelog in the repository root.

## [0.1.0] - 2026-12-19

Stage 1 of the plan: the skeleton.

### Added
- Hono app for Cloudflare Workers under `/v1`.
- `GET /v1/health` and `GET /v1/version`.
- One error format for every error (RFC 9457, `application/problem+json`) with a fixed `code` field.
- 404 for unknown paths, 405 with an `Allow` header for a wrong method, 413/415/400 checks for JSON bodies (ready for the write endpoints).
- CORS for the live site and the local dev server, `X-Request-Id` on every answer.
- Vitest tests, OpenAPI description (`openapi.yaml`) and a CI check for pull requests.
