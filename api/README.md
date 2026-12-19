# Tip Calculator API

REST API for [Tip Calculator](https://t605.github.io/TipCalculator/), built on Cloudflare Workers (free plan) with [Hono](https://hono.dev).
It exists so the project can be tested end to end with Postman, Playwright and Jira: currencies, tip calculation and saved bills, with GET, POST, PUT, PATCH and DELETE.

Documentation with every request, answer and error: **[/v1/docs](https://tip-calculator-api.yeruhi.workers.dev/v1/docs)** (Swagger UI), from [openapi.yaml](openapi.yaml).

Status: **version 1.0.0, the first stable version** (see [CHANGELOG.md](CHANGELOG.md)): health, version, the common error format, the tip calculation, logging in, currencies (anyone reads, the admin adds, changes and deletes), saved bills (each user keeps their own), exchange rates and a nightly reset of the test data, deployed to Cloudflare automatically. It is tested by unit tests on every push, by the Postman collection run with Newman every night, and by a light k6 load test; see the main README, section [Testing](../README.md#testing).

Changing data needs a login, and its passwords are not published. Access for a review can be given on request. The full contract is the Postman collection "Tip Calculator", folder 5.

## Run it on your computer

Needs Node.js 22 or newer.

```bash
cd api
npm install
npx wrangler d1 migrations apply tip-calculator-db --local
npx wrangler dev
```

The second line creates the tables and the eight currencies in a local copy of the database (once, and again after a new migration). Then open http://localhost:8787/v1/health. It should show `{"status":"ok","db":"ok"}`.

Tests, type check and the OpenAPI check:

```bash
npm test
npm run typecheck
npm run lint:openapi
```

## Endpoints

| Method | Path | Answer |
|---|---|---|
| GET | `/v1/health` | 200 `{ "status": "ok", "db": "ok" }` |
| GET | `/v1/version` | 200 `{ "version": "1.0.0", "commit": "..." }` |
| GET | `/v1/docs` | the documentation page |
| GET | `/v1/openapi.yaml` | the OpenAPI 3.1 description |
| POST | `/v1/auth/token` | 200 `{ "token": "...", "tokenType": "Bearer", "expiresIn": 3600, "role": "admin" }`; 401 `BAD_CREDENTIALS` |
| GET | `/v1/currencies` | 200 `{ "items": [...], "total": 8 }`; `?enabled=true` for switched-on ones only |
| GET | `/v1/currencies/{code}` | 200 one currency; 404 `CURRENCY_NOT_FOUND`; 400 `CODE_FORMAT` for `usd` |
| POST | `/v1/currencies` | admin: 201 + `Location`; 409 `CURRENCY_EXISTS`; 422 `CURRENCY_UNKNOWN` if Frankfurter doesn't know the code; 422 `LIMIT_REACHED` past 15 |
| PUT | `/v1/currencies/{code}` | admin: replaces name, decimals, both separators and enabled |
| PATCH | `/v1/currencies/{code}` | admin: changes only the fields sent |
| DELETE | `/v1/currencies/{code}` | admin: 204; 409 `CURRENCY_IS_DEFAULT` for USD; 409 `CURRENCY_IN_USE` if a saved bill uses it |
| GET | `/v1/bills?limit=20&offset=0` | logged in: a page of your own bills, newest first |
| POST | `/v1/bills` | logged in: 201 + `Location`; the server calculates the amounts (sending `total` gives 400 `FIELD_NOT_ALLOWED`) |
| GET | `/v1/bills/{id}` | logged in: one of your bills; someone else's bill gives 404 `BILL_NOT_FOUND`, not 403 |
| PUT | `/v1/bills/{id}` | logged in: replaces the bill and recalculates |
| PATCH | `/v1/bills/{id}` | logged in: changes the fields sent and recalculates |
| DELETE | `/v1/bills/{id}` | logged in: 204 |
| POST | `/v1/admin/reset` | admin: 200 `{ "currencies": 8, "bills": 0, "resetAt": "..." }`, the test data back to the start; demo gets 403 `FORBIDDEN_ROLE` |
| GET | `/v1/rates?base=USD&quotes=ILS,EUR` | 200 today's rates, kept for 1 hour, see below; 422 `CURRENCY_UNKNOWN` for a code not in the list; 503 `UPSTREAM_UNAVAILABLE` if Frankfurter is down |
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
| `convertTo` | Optional, same list. Adds a `converted` block at today's [Frankfurter](https://frankfurter.dev) rate, from the same 1-hour cache as `GET /v1/rates` |

Any other field is refused with 400 `FIELD_NOT_ALLOWED`. Amounts are rounded to cents; `formatted` writes them the way the site does (for example `11 500` for forints).

### GET /v1/rates

Today's rates from [Frankfurter](https://frankfurter.dev), only between the API's own switched-on currencies. `base` is required; `quotes` is optional (without it, every switched-on currency except the base).

```json
{
  "base": "USD",
  "rates": [
    { "quote": "EUR", "rate": 0.93367, "date": "2026-12-20" },
    { "quote": "ILS", "rate": 3.3321, "date": "2026-12-19" }
  ]
}
```

Each rate has the date Frankfurter published it, and dates can differ between currencies. Rates are kept for 1 hour: the header `X-Cache` is `HIT` when no Frankfurter call was needed and `MISS` when it was. Cloudflare can run several copies of the API, so a repeated call may still show `MISS` once per copy.

## Login and roles

`POST /v1/auth/token` with `{"username": "...", "password": "..."}` gives a token for 1 hour. Send it as `Authorization: Bearer <token>`.

| User | Role | May |
|---|---|---|
| `admin` | admin | everything, including adding, changing and deleting currencies |
| `demo` | user | read, calculate, keep its own saved bills |

No token gives 401 `TOKEN_MISSING`, a token this API did not issue gives 401 `TOKEN_INVALID`, a token older than 1 hour gives 401 `TOKEN_EXPIRED`, and the wrong role gives 403 `FORBIDDEN_ROLE`. The passwords are not published; access for a review can be given on request.

## Database

Cloudflare D1 (free plan), database `tip-calculator-db`. The tables come from the files in [migrations](migrations): `0001_init.sql` creates them, `0002_seed.sql` adds the eight site currencies with the same formats as `src/money.ts`, `0003_bills.sql` adds the saved bills. The deploy workflow applies new migrations before each deploy.

### Nightly reset

Every night at 03:00 UTC a Cloudflare Cron Trigger (free plan) puts the test data back to the start: every saved bill is deleted and the currencies are again the eight from `0002_seed.sql`, so a currency added, changed or switched off during testing doesn't stay. The admin can do the same at any time with `POST /v1/admin/reset`; the Postman folder 5.8 Clean up ends every run with it. Both run in one transaction, so a failure leaves the data as it was.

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

No password or key is ever committed.

| Secret | What it is |
|---|---|
| `ADMIN_PASSWORD` | Password of `admin` |
| `DEMO_PASSWORD` | Password of `demo` |
| `TOKEN_SECRET` | Signs the tokens; a random string of 32 characters or more |

On Cloudflare: Workers & Pages > tip-calculator-api > Settings > Variables and Secrets > Add, type Secret (or `npx wrangler secret put NAME`). Locally: copy `.dev.vars.example` to `.dev.vars` (it is in `.gitignore`) and put your own values there.
