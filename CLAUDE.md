# CLAUDE.md - Tip Calculator

## What it is
A small web app (Vite + React + TypeScript) that calculates tip amount, total and per-person share from a bill and a tip percentage. Layout follows the owner's screenshot: one card with Bill, Tip, Tip amount, Total. Extras: currency select (USD by default), a free tip field (no presets: tips differ by country), collapsible split section, closed at start and after Clear (owner's decision 2026-12-14; 1-5 people, tip per person, total per person), footer buttons Share result / Clear all changes (back to defaults: Bill, Tip and Number of people empty, USD; owner's decision 2026-12-14, no sample bill). Dark SaaS Glass design (dark only), the owner's panda logo in the header.
Optional currency conversion: "Convert to" a second currency shows the total and the total per person in it, with the rate and its date.
Main use is on a phone in a restaurant; nothing is saved and there is no export (owner's decision, 2026-12-14). Being reworked as a second web-testing portfolio app.

## Decisions (do not "correct")
- Calculation logic lives in `src/calc.ts` (pure, unit-tested); the UI only calls it.
- Money is written per currency with a fixed table in `src/money.ts` (USD `1,234.50`, EUR `1.234,50`, PLN `1 234,50`, CHF `1'234.50`, HUF no decimals), never from the browser's language, so every device shows the same text. Input accepts comma or dot and strips other characters. (Replaced the old "always comma, two decimals" rule on 2026-12-14 at the owner's request.)
- The site uses its own API (owner's decision 2026-12-19): the currency list from `GET /v1/currencies?enabled=true` (`src/currencies.ts`, `src/useCurrencyList.ts`), starting with and falling back to the eight built-in currencies of `src/money.ts`; rates from `GET /v1/rates` first, then Frankfurter `/v2/rates?base=EUR&quotes=...` directly if the API fails. API address in `src/api.ts` (`VITE_API_URL` overrides it). The site itself saves nothing but the rate copy.
- Exchange rates: downloaded only when conversion is switched on, at most once a day, saved in localStorage `tip-calculator:rates` (format with `base`, `per`, `source`). Offline: older saved rates are used and the note says so; nothing saved: an error and a "Try again" button.
- Limits: tip 0-100%, people 1-5 (empty counts as 0% / 1 person). Out of range shows an error under the field and "—" in the result boxes.
- Tip amount and Total are read-only outputs, never editable.
- No UI library and no state library: plain React state and plain CSS with variables.
- Design: Dark SaaS Glass, the same palette as the owner's Expense Tracker (tokens in `src/index.css`). Dark only, no light theme.
- Phone first: made for screens 360-430 px wide (owner tests on Samsung Galaxy A56, also Xiaomi). Inputs 16 px+ so phones do not zoom, touch targets 44 px+, safe-area padding.
- This is a Node project, so the Python `.bat` launcher / release-zip pattern from the shared CLAUDE.md does not apply.

- Web testing: every control and result has a `data-testid` (list in README "Testing the web app"). Keep them stable: do not rename or remove one without updating the README and telling the owner, because his UI tests depend on them. `rates-note` carries `data-status` (loading/ready/saved/error) and `data-source` (api/frankfurter); `currency-select` carries `data-source` (api/built-in). Sample answers for mocks: `test-data/api-currencies.json`, `test-data/api-rates.json`, `test-data/frankfurter-rates.json` (unit tests check the README numbers against them).

## Versions
Version lives in `package.json` and is shown in the app (`data-testid="app-version"`). Every release gets an entry in `CHANGELOG.md` and a GitHub release with the same notes. 1.0.0 = first public release (2026-12-14).

## Files
- `src/calc.ts`, `src/calc.test.ts` - calculation, limits and tests
- `src/money.ts`, `src/money.test.ts` - currencies and money format
- `src/api.ts` - API address and the shared JSON request
- `src/currencies.ts`, `src/currencies.test.ts` - currency list from the API with the built-in fallback; `src/useCurrencyList.ts` - React hook
- `src/rates.ts`, `src/rates.test.ts` - exchange rates (API first, then Frankfurter), saved copy, conversion; `src/useRates.ts` - React hook
- `src/App.tsx`, `src/App.css`, `src/index.css` - UI
- `CHANGELOG.md` - release notes
- `index.html`, `vite.config.ts`, `vitest.config.ts` (site tests; leaves out `api/`), `tsconfig.json`, `package.json`
- `postman/` - export of the Postman collection and a password-free environment; `.github/workflows/api-tests.yml` runs it with Newman (04:00 UTC, after API deploys, on push to postman/, by hand) and starts `deploy.yml`, which puts the report at `/reports/postman/` on the site. Needs repo secrets ADMIN_PASSWORD and DEMO_PASSWORD. The PWA must not answer for `/reports/` (`navigateFallbackDenylist` in vite.config.ts).
- `.github/workflows/ui-tests.yml` runs `npx playwright test` (e2e/) against the live site: 04:30 UTC, after a push-triggered site deploy, on push/PR to e2e/ or playwright.config.ts, by hand. It starts `deploy.yml` with `ui_report_run_id`, which puts the report at `/reports/playwright/`. Report deploys are workflow_dispatch, which ui-tests skips, so there is no loop.
- `load/` - light k6 load test of the live API (10 VUs, 1 min, read-only; owner's yes 2026-12-19); `.github/workflows/load-test.yml` runs it by hand only. Keep it light: Cloudflare free plan is 100 000 requests a day, and never load-test GitHub Pages.
- `api/` - the Tip Calculator API (Cloudflare Workers + Hono, own `package.json`, tests and `README.md`). Built stage by stage from the owner's plan doc "План своего API для Tip Calculator"; its contract is folder 5 of the Postman collection "Tip Calculator". `.github/workflows/api.yml` runs its tests. No secrets in git: `api/.dev.vars` is ignored.

## Running
Needs Node.js (nodejs.org). `npm install`, then `npm run dev` (http://localhost:5173).
A terminal opened before Node was installed will not find `npm`; open a new one.

## Testing
The owner writes the UI tests himself, test by test, to learn Playwright. `e2e/` + `playwright.config.ts` are the base he asked for on 2026-12-19 (one example spec, desktop Chrome + Pixel 7, baseURL from BASE_URL, live site by default); don't add tests there unless he asks, and don't change his assertions: if one fails in CI, tell him which and why. Vitest leaves out `e2e/**`. `npm test` (Vitest), `npx tsc -b`, `npx vite build`. The UI was checked by hand in a browser at 375px and desktop width in light and dark mode; not tested on a real phone.

## Publishing
- Installable PWA via `vite-plugin-pwa` (manifest + service worker generated at build). `base: './'` in `vite.config.ts` so it works under a GitHub Pages sub-path.
- Logo: the owner's panda logo (`src/assets/logo.png`, 93x66, copied unchanged from Expense Tracker) in the header. Icons in `public/` are that logo, unchanged, centred on its own dark background and resized; never redraw or replace it. The owner chose to show his logo in this public repo (2026-12-14); this replaces the earlier neutral "%" icon. Because the source is small, the 512 px icons look soft; a larger source file would fix that.
- `.github/workflows/deploy.yml` tests, builds and deploys to GitHub Pages on push to `main`.
- Service-worker registration could not be verified in the built-in preview browser (it refuses to register one); test install and offline on a real phone after publishing.

## Git
Repository initialised locally (branch `main`). Publish with GitHub Desktop; `git` is also at /mingw64/bin.

## Prompt for a similar project
Reusable template (fill the <...>); from the wrap-up of this project on 2026-09-30.

```text
Create <app name> with <stack/template> in <exact folder>.
Purpose/audience: <private | public lesson | for users>. Data rules: <none | no logo | no keys>.
Screens to match: <attached screenshots, one per section>.
Behaviour: <what is editable, what is calculated, example input -> exact output>.
Extras: <list all features now, including reset/share/dark mode/PWA>.
Publish: <where, how, who does which step>.
Work rules: check tools installed first (Node etc.; I open a NEW terminal after
installing); logic in a tested module; verify in a browser; list what was NOT tested.
```

What cost the most rounds last time, and the sentence that prevents it:
- Node not installed / old terminal -> "Check Node first and tell me."
- Wrong folder, stray duplicate -> give the exact target folder.
- Features arriving one by one -> list all features and all screenshots up front.
- Stray pasted text -> re-read pasted text from lessons before sending.
- GitHub Pages: set Source = GitHub Actions BEFORE the first push; Pages is in the
  repository Settings, not the account settings.
- Logo: always the owner's own panda logo, unchanged.
