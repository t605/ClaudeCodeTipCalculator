# Tip Calculator

A mobile-first web app that works out the tip, the total and each person's share of a restaurant bill, and can show the total in a second currency.
It is also a public practice target for web test automation: every control has a stable test id, and the rules below say exactly what the app should do.

Link : https://t605.github.io/TipCalculator/
**Current version:** 1.0.0 (see [CHANGELOG.md](CHANGELOG.md))

## Features
- **Instant results:** tip amount, total, tip per person and total per person update as you type.
- **Free tip percentage** from 0 to 100%, because usual tips differ by country.
- **Bill splitting** between 1 and 5 people.
- **Eight currencies** (USD by default; EUR, GBP, ILS, PLN, CZK, HUF, CHF), each written the way it usually is: `1,234.50` USD, `1.234,50` EUR, `1 234,50` PLN, `1'234.50` CHF, `1 235` HUF.
- **Currency conversion:** show the total in a second currency, with the exchange rate and its date. Works offline with the last saved rates.
- **Clear validation:** out-of-range input is marked with an error message and the results show "—" instead of a wrong number.
- **Share result** through the phone's share sheet, or copied to the clipboard on desktop.
- **Installable app (PWA)** with a Dark SaaS Glass design, made for phone screens 360-430 px wide.
- **Private by design:** no account, no tracking; nothing is stored except the day's exchange rates.

## How to use
1. Enter the bill amount (comma or dot both work) and pick its currency.
2. Enter the tip percentage. The tip amount and the total appear at once.
3. Optional: in **Convert to**, choose a second currency to see the total in it.
4. Optional: tap **Are you splitting the bill?** to open it and enter the number of people (1-5) to see each person's share.
5. Tap **Share result** to send the summary, or **Clear all changes** to start again (empty bill, tip and number of people, USD).

### Install on your phone
- Android (Chrome, Edge, Samsung Internet): open the live demo, then menu > **Install app** or **Add to Home screen**.
- iPhone (Safari): open the live demo, then **Share** > **Add to Home Screen**.

## Exchange rates
Rates come from [Frankfurter](https://frankfurter.dev), a free API with European Central Bank reference rates (no key needed). The app sends one request only when conversion is switched on, at most once a day, and keeps the answer in the browser's localStorage. Offline, it uses the last saved rates and says so; with nothing saved, it shows an error and a **Try again** button. ECB rates are published once per working day, so they are reference rates, not the rate a bank or card will charge.

## Tech stack
- [React 19](https://react.dev) + [TypeScript](https://www.typescriptlang.org) on [Vite](https://vite.dev)
- [vite-plugin-pwa](https://vite-pwa-org.netlify.app) for the installable app and offline support
- [Vitest](https://vitest.dev) for unit tests
- Plain CSS with variables; no UI or state library
- GitHub Actions + GitHub Pages for deployment

## Getting started
Requirements: [Node.js](https://nodejs.org) 20 or newer (open a new terminal after installing it).

```
git clone https://github.com/t605/TipCalculator.git
cd TipCalculator
npm install
npm run dev
```

Then open http://localhost:5173.

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm test` | Run the unit tests |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the built app locally |

## Project structure
```
src/
  calc.ts        tip, total and split calculation, input limits
  money.ts       currencies and money format
  rates.ts       exchange rates: download, saved copy, conversion
  useRates.ts    React hook that loads the rates
  App.tsx        the user interface
  *.test.ts      unit tests
test-data/
  frankfurter-rates.json   sample rate response for UI tests
.github/workflows/deploy.yml   test, build and deploy on every push to main
```

## Deployment
Every push to `main` runs the unit tests, builds the app and publishes it to GitHub Pages (repository **Settings > Pages > Source: GitHub Actions**). The build uses relative paths, so it works under any repository name.

## API

Tip Calculator also has its own REST API on Cloudflare Workers: tip calculation, currencies and saved bills, with GET, POST, PUT, PATCH and DELETE. Documentation: [tip-calculator-api.yeruhi.workers.dev/v1/docs](https://tip-calculator-api.yeruhi.workers.dev/v1/docs). Code, error codes and how to run it: [api/README.md](api/README.md).

## Testing the web app

This app is a practice target for web test automation (Playwright, Selenium, Cypress). The unit tests (`npm test`) cover the logic only; UI tests are written separately.

### Where to run the tests
- Locally: `npm run dev`, then http://localhost:5173.
- The live site: https://t605.github.io/TipCalculator/

### Stable selectors (`data-testid`)
Prefer these over text or CSS classes; they do not change when the design changes.

| data-testid | What it is |
|---|---|
| `app-title`, `logo` | Heading and panda logo |
| `bill-input` | Bill amount (accepts comma or dot) |
| `currency-select` | Bill currency, USD by default |
| `tip-input` | Tip percent, 0-100 |
| `tip-error` | Error under Tip, only while the tip is above 100 |
| `tip-amount`, `total` | Results in the bill currency |
| `convert-select` | "Convert to"; value `""` means No conversion |
| `converted-total` | Total in the second currency (only while a second currency is chosen) |
| `rates-note` | Rate line; its `data-status` is `loading`, `ready`, `saved` (offline copy) or `error` |
| `rates-retry` | "Try again", only when `data-status="error"` |
| `split-toggle` | Opens and closes the split section (`aria-expanded`) |
| `split-body` | Split section, only while open |
| `people-input` | Number of people, 1-5 |
| `people-error` | Error under Number of people, only while it is 0 or above 5 |
| `tip-per-person`, `total-per-person` | Per-person results |
| `converted-per-person` | Total per person in the second currency |
| `share-button`, `clear-button` | Footer buttons |
| `app-version` | App version under the footer buttons, e.g. `Version 1.0.0` |
| `share-note` | Short message after Share ("Copied to clipboard", "Could not share", "Fix the highlighted field first") |

Every field also has a visible label, so `getByLabel('Bill')`, `getByLabel('Total')` and `getByRole('button', { name: 'Clear all changes' })` work too. Invalid fields get `aria-invalid="true"`.

### Rules to test against
- Defaults (also after "Clear all changes"): Bill, Tip and Number of people empty (their placeholders show `0.00`, `0` and `1`), USD, split section closed, no conversion. Every result shows `0.00`.
- Example: bill `321.00`, tip `10`, 2 people gives tip `32.10`, total `353.10`, per person `16.05` and `176.55`.
- Bill: letters and extra separators are removed while typing; empty counts as 0.
- Tip: empty counts as 0%. `0` and `100` are valid; `100.01` and above show "Tip must be from 0 to 100%" and every result shows `—`.
- People: empty counts as 1. `1` and `5` are valid; `0` or `6`-`99` show "Number of people must be from 1 to 5" and every result shows `—`. Only digits can be typed, at most two.
- Money format is fixed per currency (it does not depend on the browser's language): USD/GBP/ILS `1,234.50`, EUR `1.234,50`, PLN/CZK `1 234,50` (plain space), CHF `1'234.50`, HUF `1 235` (no decimals).
- "Convert to" lists every currency except the bill currency. Choosing the same currency for the bill switches conversion off.
- With the sample rates below and the example above (bill `321.00`, tip `10`, 2 people), choosing ILS gives `1 USD = 3.2000 ILS · rates of 2026-12-14 (Frankfurter)`, Total in ILS `1,129.92` and per person `564.96`; offline it says `offline, saved rates of …`.

### Making exchange rates predictable
Rates come from one request: `GET https://api.frankfurter.dev/v2/rates?base=EUR&quotes=USD,GBP,ILS,PLN,CZK,HUF,CHF`. Answer it yourself with `test-data/frankfurter-rates.json` (round numbers: 1 EUR = 1.25 USD = 4 ILS, so 1 USD = 3.2 ILS), and start each test with clean storage, because the app keeps the downloaded rates for the day in localStorage under `tip-calculator:rates`.

Playwright example:

```ts
import { test, expect } from '@playwright/test'

// Block the service worker, so page.route sees the rate request.
test.use({ serviceWorkers: 'block' })

test('converts the total to ILS', async ({ page }) => {
  await page.route('https://api.frankfurter.dev/v2/rates**', (route) =>
    route.fulfill({ path: 'test-data/frankfurter-rates.json' }),
  )
  await page.goto('http://localhost:5173')
  await page.getByTestId('bill-input').fill('321.00')
  await page.getByTestId('tip-input').fill('10')
  await page.getByTestId('split-toggle').click() // the split section starts closed
  await page.getByTestId('people-input').fill('2')
  await page.getByTestId('convert-select').selectOption('ILS')
  await expect(page.getByTestId('rates-note')).toHaveAttribute('data-status', 'ready')
  await expect(page.getByTestId('converted-total')).toHaveText('1,129.92')
})
```

Error and offline cases: answer with `route.fulfill({ status: 503 })` or `route.abort()` (no saved rates gives `data-status="error"` and the Try again button), or first save rates for an earlier day in localStorage and then abort the request (gives `data-status="saved"`).

Share: desktop Chromium usually has no share sheet, so the app copies the text instead; grant `clipboard-read` and `clipboard-write` permissions to check the copied text.
