# Tip Calculator API

REST API for [Tip Calculator](https://t605.github.io/TipCalculator/), built on Cloudflare Workers (free plan) with [Hono](https://hono.dev).
It exists so the project can be tested end to end with Postman, Playwright and Jira: currencies, tip calculation and saved bills, with GET, POST, PUT, PATCH and DELETE.

Status: **stage 4 of 13**: health, version, the common error format, the tip calculation and reading currencies from the database, deployed to Cloudflare automatically.

Changing data will need a login (from stage 5), and its passwords are not published. Access for a review can be given on request. The full contract is the Postman collection "Tip Calculator", folder 5.

## Run it on your computer

Needs Node.js 22 or newer.

```bash
cd api
npm install
npx wrangler d1 migrations apply tip-calculator-db --local
npx wrangler dev
```

The second line creates the tables and the eight currencies in a local copy of the database (once, and again after a new migration). Then open http://localhost:8787/v1/health. It should show `{"status":"ok","db":"ok"}`.

Tests and type check:

```bash
npm test
npm run typecheck
```

## Endpoints so far

| Method | Path | Answer |
|---|---|---|
| GET | `/v1/health` | 200 `{ "status": "ok", "db": "ok" }` |
| GET | `/v1/version` | 200 `{ "version": "0.4.0", "commit": "..." }` |
| GET | `/v1/currencies` | 200 `{ "items": [...], "total": 8 }`; `?enabled=true` for switched-on ones only |
| GET | `/v1/currencies/{code}` | 200 one currency; 404 `CURRENCY_NOT_FOUND`; 400 `CODE_FORMAT` for `usd` |
| POST | `/v1/calculate` | 200 with the tip, total and share per person, see below |

Full description: [openapi.yaml](openapi.yaml).

### POST /v1/calculate

The same calculation as the site: it uses the site's own `src/calc.ts` and `src/money.ts`, so both always agree. Nothing is saved.

```bash
curl -X POST https://tip-calculator-api.yeruhi.workers.dev/v1/calculate \
  -H "Content-Type: application/json" \
  -d '{"bill": 321, "tipPercent": 10, "people": 2, "currency": "USD"}'
```

```json
{
  "bill": 321, "tipPercent": 10, "people": 2, "currency": "USD",
  "tipAmount": 32.1, "total": 353.1, "tipPerPerson": 16.05, "totalPerPerson": 176.55,
  "formatted": { "tipAmount": "32.10", "total": "353.10", "tipPerPerson": "16.05", "totalPerPerson": "176.55" }
}
```

| Field | Rule |
|---|---|
| `bill` | Number, more than 0 |
| `tipPercent` | Number, 0 to 100 |
| `people` | Whole number, 1 to 5 |
| `currency` | A switched-on currency from `GET /v1/currencies` (the eight site currencies to start with) |
| `convertTo` | Optional, same list. Adds a `converted` block at today's [Frankfurter](https://frankfurter.dev) rate |

Any other field is refused with 400 `FIELD_NOT_ALLOWED`. Amounts are rounded to cents; `formatted` writes them the way the site does (for example `11 500` for forints).

## Database

Cloudflare D1 (free plan), database `tip-calculator-db`. The tables come from the files in [migrations](migrations): `0001_init.sql` creates them, `0002_seed.sql` adds the eight site currencies with the same formats as `src/money.ts`. The deploy workflow applies new migrations before each deploy.

## Deploy

Every push to `main` that touches `api/` runs [.github/workflows/api.yml](../.github/workflows/api.yml): tests and type check, then `wrangler deploy`, then a check that the live `/v1/health` answers `ok` and `/v1/version` shows the commit just deployed. The address is printed in the run's summary.

It needs two repository secrets (Settings > Secrets and variables > Actions):

| Secret | Where it comes from |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Cloudflare > My Profile > API Tokens > Create Token > template "Edit Cloudflare Workers", plus the permission Account > D1 > Edit |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare > Workers & Pages > Account details |

Without them the deploy job is skipped with a warning, so the checks stay green. To deploy by hand after adding them: Actions > API checks and deploy > Run workflow.

## Error codes

Every error answer has `Content-Type: application/problem+json` and this shape (RFC 9457):

```json
{
  "type": "https://github.com/t605/TipCalculator/blob/main/api/README.md#error-codes",
  "title": "Not found",
  "status": 404,
  "detail": "There is no /v1/currencie",
  "code": "ROUTE_NOT_FOUND",
  "instance": "/v1/currencie",
  "requestId": "2b19fa6d-..."
}
```

`code` never changes between versions; the wording of `detail` may. Some errors also have `errors: [{ "field": "...", "message": "..." }]`.

| HTTP | code | When |
|---|---|---|
| 400 | `INVALID_JSON` | The body is not valid JSON or is not an object |
| 400 | `FIELD_REQUIRED`, `FIELD_TYPE`, `FIELD_NOT_ALLOWED`, `CODE_FORMAT` | A field is missing, has the wrong type, must not be sent, or a currency code is not 3 capital letters |
| 401 | `TOKEN_MISSING`, `TOKEN_INVALID`, `TOKEN_EXPIRED`, `BAD_CREDENTIALS` | No token, a bad or old token, wrong user name or password |
| 403 | `FORBIDDEN_ROLE` | The token is fine but the role may not do this |
| 404 | `ROUTE_NOT_FOUND`, `CURRENCY_NOT_FOUND`, `BILL_NOT_FOUND` | No such path or record |
| 405 | `METHOD_NOT_ALLOWED` | Known path, unsupported method; see the `Allow` header |
| 409 | `CURRENCY_EXISTS`, `CURRENCY_IS_DEFAULT`, `CURRENCY_IN_USE` | The change conflicts with current data |
| 413 | `BODY_TOO_LARGE` | Body over 10 KB |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | A write without `Content-Type: application/json` |
| 422 | `TIP_OUT_OF_RANGE`, `PEOPLE_OUT_OF_RANGE`, `BILL_NOT_POSITIVE`, `CURRENCY_UNKNOWN`, `CURRENCY_DISABLED`, `LIMIT_REACHED` | The request is readable but breaks a rule |
| 500 | `INTERNAL` | Unexpected error (no internal details are shown) |
| 503 | `UPSTREAM_UNAVAILABLE`, `DB_UNAVAILABLE` | Frankfurter or the database does not answer |

Rule of thumb: 400 = "I could not read the request", 422 = "I read it, but it is not allowed".

## Secrets

No password or key is ever committed. Locally they go in `api/.dev.vars` (copy `.dev.vars.example`; the file is in `.gitignore`). On Cloudflare they are set with `npx wrangler secret put NAME`.
