# Tip Calculator API

REST API for [Tip Calculator](https://t605.github.io/TipCalculator/), built on Cloudflare Workers (free plan) with [Hono](https://hono.dev).
It exists so the project can be tested end to end with Postman, Playwright and Jira: currencies, tip calculation and saved bills, with GET, POST, PUT, PATCH and DELETE.

Status: **stage 2 of 13** (skeleton with health, version and error format, deployed to Cloudflare automatically). The full contract is the Postman collection "Tip Calculator", folder 5.

## Run it on your computer

Needs Node.js 22 or newer.

```bash
cd api
npm install
npx wrangler dev
```

Then open http://localhost:8787/v1/health. It should show `{"status":"ok","db":"not-configured"}`.

Tests and type check:

```bash
npm test
npm run typecheck
```

## Endpoints so far

| Method | Path | Answer |
|---|---|---|
| GET | `/v1/health` | 200 `{ "status": "ok", "db": "not-configured" }` |
| GET | `/v1/version` | 200 `{ "version": "0.2.0", "commit": "..." }` |

Full description: [openapi.yaml](openapi.yaml).

## Deploy

Every push to `main` that touches `api/` runs [.github/workflows/api.yml](../.github/workflows/api.yml): tests and type check, then `wrangler deploy`, then a check that the live `/v1/health` answers `ok` and `/v1/version` shows the commit just deployed. The address is printed in the run's summary.

It needs two repository secrets (Settings > Secrets and variables > Actions):

| Secret | Where it comes from |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Cloudflare > My Profile > API Tokens > Create Token > template "Edit Cloudflare Workers" |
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
