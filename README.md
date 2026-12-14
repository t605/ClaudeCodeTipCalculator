# Tip Calculator

Live: https://t605.github.io/TipCalculator/

Enter a bill and a tip percentage; the tip amount, total and per-person share update as you type.

## Run
1. Install Node.js from https://nodejs.org (open a new terminal afterwards).
2. In this folder:

```
npm install
npm run dev
```

3. Open http://localhost:5173.

## Other commands
- `npm test` - run unit tests
- `npm run build` - type-check and build to `dist/`

## Features
- Bill and Tip are editable (comma or dot decimals); Tip amount and Total are calculated.
- Tip is a free field from 0 to 100%, because tips differ by country. Above 100% an error appears and the results show "—".
- Currency selector (USD by default; EUR, GBP, ILS, PLN, CZK, HUF, CHF). Amounts are written the way each currency usually is: `1,234.50` USD, `1.234,50` EUR, `1 234,50` PLN, `1'234.50` CHF, `1 235` HUF.
- "Convert to": pick a second currency to see the total (and the total per person) in it, with the rate and its date. Rates come from [Frankfurter](https://frankfurter.dev) (European Central Bank rates, free, no key), downloaded at most once a day and saved in the browser. Offline, the last saved rates are used and marked "offline"; with nothing saved, an error and a "Try again" button appear.
- Collapsible "Are you splitting the bill?" section: number of people (1-5) gives tip per person and total per person. 0 or more than 5 shows an error.
- Footer buttons: Share result (system share sheet, or copies a summary; closing the share sheet is not an error), Clear all changes (back to defaults: 321.00 USD, 10%, 2 people).
- Dark SaaS Glass design with the panda logo; made for phones (360-430 px wide) and works from 320 px.

## Install as an app (PWA)
Open the published site on your phone or PC, then:
- Android / Chrome / Edge: menu > "Install app" (or "Add to Home screen").
- iPhone: Safari > Share > "Add to Home Screen".

## Publish on GitHub Pages
1. Publish this folder as a public repository (GitHub Desktop: Publish repository).
2. On GitHub: Settings > Pages > Source: "GitHub Actions".
3. Every push to `main` runs tests, builds and deploys. The site is at
   `https://<your-username>.github.io/<repository-name>/`.

## Testing the web app

This app is a practice target for web test automation (Playwright, Selenium, Cypress). The unit tests (`npm test`) cover the logic only; UI tests are written separately.

### Where to run the tests
- Locally: `npm run dev`, then http://localhost:5173.
- The published site on GitHub Pages (see "Publish on GitHub Pages" below).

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
| `share-note` | Short message after Share ("Copied to clipboard", "Could not share", "Fix the highlighted field first") |

Every field also has a visible label, so `getByLabel('Bill')`, `getByLabel('Total')` and `getByRole('button', { name: 'Clear all changes' })` work too. Invalid fields get `aria-invalid="true"`.

### Rules to test against
- Defaults (also after "Clear all changes"): bill `321.00`, USD, tip `10`, 2 people, split open, no conversion. Results: tip `32.10`, total `353.10`, per person `16.05` and `176.55`.
- Bill: letters and extra separators are removed while typing; empty counts as 0.
- Tip: empty counts as 0%. `0` and `100` are valid; `100.01` and above show "Tip must be from 0 to 100%" and every result shows `—`.
- People: empty counts as 1. `1` and `5` are valid; `0` or `6`-`99` show "Number of people must be from 1 to 5" and every result shows `—`. Only digits can be typed, at most two.
- Money format is fixed per currency (it does not depend on the browser's language): USD/GBP/ILS `1,234.50`, EUR `1.234,50`, PLN/CZK `1 234,50` (plain space), CHF `1'234.50`, HUF `1 235` (no decimals).
- "Convert to" lists every currency except the bill currency. Choosing the same currency for the bill switches conversion off.
- With the sample rates below and the defaults, choosing ILS gives `1 USD = 3.2000 ILS · rates of 2026-12-14 (Frankfurter)`, Total in ILS `1,129.92` and per person `564.96`; offline it says `offline, saved rates of …`.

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
  await page.getByTestId('convert-select').selectOption('ILS')
  await expect(page.getByTestId('rates-note')).toHaveAttribute('data-status', 'ready')
  await expect(page.getByTestId('converted-total')).toHaveText('1,129.92')
})
```

Error and offline cases: answer with `route.fulfill({ status: 503 })` or `route.abort()` (no saved rates gives `data-status="error"` and the Try again button), or first save rates for an earlier day in localStorage and then abort the request (gives `data-status="saved"`).

Share: desktop Chromium usually has no share sheet, so the app copies the text instead; grant `clipboard-read` and `clipboard-write` permissions to check the copied text.
