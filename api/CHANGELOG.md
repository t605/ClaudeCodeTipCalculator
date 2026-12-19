# Changelog - Tip Calculator API

Versions follow [Semantic Versioning](https://semver.org/). The site has its own changelog in the repository root.

## [1.0.0] - 2026-12-19

Stage 13 of the plan: the first stable version. No change to the endpoints, requests or answers since 0.10.0; from now on a change that breaks a request or an answer gets a new major version.

### What 1.0.0 includes
- `GET /v1/health`, `GET /v1/version`.
- `POST /v1/calculate`: tip, total and per-person shares, with conversion to a second currency.
- `POST /v1/auth/token`: token login, roles admin and demo.
- `/v1/currencies`: full CRUD (admin), switching a currency on and off, checked against Frankfurter when added.
- `/v1/bills`: full CRUD of saved bills, each user sees only their own.
- `GET /v1/rates`: exchange rates between switched-on currencies, cached for 1 hour.
- `POST /v1/admin/reset` and a nightly reset of the test data at 03:00 UTC.
- Errors as RFC 9457 problem+json with stable `code` values; documentation at `/v1/docs` (OpenAPI 3.1).

### Tested by
- 161 unit tests (Vitest) on every push, before the deploy.
- The Postman collection, run by Newman against the live API every night and after every deploy (57 requests, 202 checks in the last run).
- A light k6 load test, run by hand.

## [0.10.0] - 2026-12-19

Stage 9 of the plan: cleaning up the test data.

### Added
- `POST /v1/admin/reset` (admin only): deletes every saved bill and currency and adds the eight site currencies again, in one transaction. Answers `{ "currencies": 8, "bills": 0, "resetAt": "..." }`. The demo user gets 403 `FORBIDDEN_ROLE`.
- A Cloudflare Cron Trigger runs the same reset every night at 03:00 UTC.

## [0.9.0] - 2026-12-19

Stage 8 of the plan: exchange rates.

### Added
- `GET /v1/rates?base=USD&quotes=ILS,EUR`: today's Frankfurter rates between the API's own switched-on currencies, each with its own date. Without `quotes`, every switched-on currency except the base. 400 for a missing or badly written code, 422 `CURRENCY_UNKNOWN` or `CURRENCY_DISABLED` for a code not in the list, 503 `UPSTREAM_UNAVAILABLE` when Frankfurter is down.
- Rates are kept for 1 hour; the `X-Cache` header says `HIT` or `MISS`. Only the rates not in the cache are asked from Frankfurter, and a failed answer is not kept.

### Changed
- `POST /v1/calculate` with `convertTo` uses the same 1-hour cache.

## [0.8.0] - 2026-12-19

Documentation (stage 10 of the plan, done right after stage 7).

### Added
- `GET /v1/docs`: the documentation page (Swagger UI) with every endpoint, request, answer, error and the token login.
- `GET /v1/openapi.yaml`: the OpenAPI 3.1 description it reads.
- CI checks the OpenAPI file with Redocly on every pull request, and the deploy checks that `/v1/docs` answers.

## [0.7.0] - 2026-12-19

Stage 7 of the plan: saved bills.

### Added
- `bills` table (migration `0003_bills.sql`).
- `GET /v1/bills` with `limit` (1 to 50) and `offset`, and `POST`, `GET`, `PUT`, `PATCH`, `DELETE /v1/bills/{id}` for the logged-in user's own bills. The server calculates and stores the amounts; sending them gives 400 `FIELD_NOT_ALLOWED`. Someone else's bill gives 404 `BILL_NOT_FOUND`, so nobody learns that the id exists. At most 100 bills per user (422 `LIMIT_REACHED`).
- Deleting a currency that a saved bill uses gives 409 `CURRENCY_IN_USE`.

### Changed
- The calculation rules live in one place (`api/src/lib/tip.ts`) for both `/v1/calculate` and the bills.

## [0.6.0] - 2026-12-19

Stage 6 of the plan: changing currencies.

### Added
- `POST /v1/currencies` (admin): adds a currency after Frankfurter confirms the code and gives its name; 201 with `Location`. 409 `CURRENCY_EXISTS` for a duplicate, 422 `CURRENCY_UNKNOWN` for a code Frankfurter doesn't know, 422 `LIMIT_REACHED` past 15 currencies.
- `PUT` and `PATCH /v1/currencies/{code}` (admin): replace all editable fields or change some. The default currency must stay switched on (409 `CURRENCY_IS_DEFAULT`).
- `DELETE /v1/currencies/{code}` (admin): 204; the default currency can't be deleted.
- Field checks for name, decimals (0 to 3), separators (they must differ) and enabled.

## [0.5.0] - 2026-12-19

Stage 5 of the plan: logging in and roles.

### Added
- `POST /v1/auth/token`: `admin` (role admin) or `demo` (role user) logs in with a password and gets a JWT (HS256) for 1 hour. Wrong name or password gives 401 `BAD_CREDENTIALS`.
- Role check for the write endpoints of the next stages: 401 `TOKEN_MISSING`, `TOKEN_INVALID`, `TOKEN_EXPIRED` (with `WWW-Authenticate: Bearer`) and 403 `FORBIDDEN_ROLE`.
- Passwords and the signing key are Worker secrets (`ADMIN_PASSWORD`, `DEMO_PASSWORD`, `TOKEN_SECRET`) and are compared in constant time.

## [0.4.0] - 2026-12-19

Stage 4 of the plan: the database and reading currencies.

### Added
- Cloudflare D1 database with migrations: the `currencies` table and the eight site currencies, written the same way as `src/money.ts`.
- `GET /v1/currencies` (with `?enabled=true|false`) and `GET /v1/currencies/{code}` (404 `CURRENCY_NOT_FOUND`, 400 `CODE_FORMAT`).
- 503 `DB_UNAVAILABLE` when the database does not answer.
- The deploy workflow applies migrations before deploying and checks that `/v1/health` reports `db: ok`.

### Changed
- `/v1/health` reports `db: ok` once the database answers.
- `POST /v1/calculate` takes currencies and their formats from the database, so a currency added there can be used at once; a switched-off one gives 422 `CURRENCY_DISABLED`.
- `src/money.ts` has `formatAmount(value, format)`, used by both the site and the API.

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
