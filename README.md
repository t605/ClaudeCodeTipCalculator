# Claude Code Tip Calculator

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
