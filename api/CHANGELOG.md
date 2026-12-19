# Changelog - Tip Calculator API

Versions follow [Semantic Versioning](https://semver.org/). The site has its own changelog in the repository root.

## [0.3.0] - 2026-12-19

Stage 3 of the plan: the tip calculation.

### Added
- `POST /v1/calculate` with the site's own calculation (`src/calc.ts`) and money format (`src/money.ts`): tip, total and share per person, rounded to cents and also written the way the site shows them.
- Optional `convertTo`: the same amounts in another currency at today's Frankfurter rate (503 `UPSTREAM_UNAVAILABLE` when Frankfurter does not answer).
- Field checks with one rule for all write endpoints: 400 when the request can't be read (missing field, wrong type, unknown field, badly written currency code), 422 when it breaks a rule (bill not above 0, tip outside 0 to 100, people outside 1 to 5, unknown currency). Every wrong field is listed in `errors`.

## [0.2.0] - 2026-12-19

Stage 2 of the plan: automatic deploy.

### Added
- The API workflow deploys to Cloudflare Workers after the tests pass on `main`, then checks that the live `/v1/health` answers and `/v1/version` shows the deployed commit.
- The deploy is skipped with a warning while the Cloudflare secrets are missing.

### Changed
- Pushes that change only the API no longer rebuild the GitHub Pages site.

## [0.1.0] - 2026-12-19

Stage 1 of the plan: the skeleton.

### Added
- Hono app for Cloudflare Workers under `/v1`.
- `GET /v1/health` and `GET /v1/version`.
- One error format for every error (RFC 9457, `application/problem+json`) with a fixed `code` field.
- 404 for unknown paths, 405 with an `Allow` header for a wrong method, 413/415/400 checks for JSON bodies (ready for the write endpoints).
- CORS for the live site and the local dev server, `X-Request-Id` on every answer.
- Vitest tests, OpenAPI description (`openapi.yaml`) and a CI check for pull requests.
