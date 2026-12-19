# UI tests (Playwright)

Tests for the Tip Calculator site, written with [Playwright](https://playwright.dev). Each test opens the site in a real browser, types into the fields and checks what the page shows. They run in two browsers: desktop Chrome and a phone (Pixel 7, Playwright's closest match to a Galaxy A56).

Selectors: use `page.getByTestId(...)` with the ids listed in the main README, section "Stable selectors". They don't change when the design changes.

## First time on your computer

The full one-time setup (winget, Node.js, Playwright, Postman, Newman, k6) and fixes for common errors are in [docs/TROUBLESHOOTING.md](../docs/TROUBLESHOOTING.md).


In PowerShell, in the repository folder:

```powershell
npm install
npx playwright install
```

The second command downloads the browsers Playwright uses (once, a few hundred MB).

## Run the tests

```powershell
npx playwright test
```

This runs every file in `e2e/` against the live site https://t605.github.io/TipCalculator/. Useful options:

- `npx playwright test --project=mobile-android` runs only the phone version.
- `npx playwright test --headed` shows the browser while it works.
- `npx playwright test --ui` opens Playwright's window, where you can run one test at a time and watch each step.

To test your local copy instead, start it with `npm run dev` in one window and in another run:

```powershell
$env:BASE_URL="http://localhost:5173/"; npx playwright test
```

## See the report

```powershell
npx playwright show-report
```

It opens an HTML page with every test, how long it took and, for a failed one, a screenshot and a trace you can step through.

## In GitHub Actions

The workflow `.github/workflows/ui-tests.yml` (**UI tests (Playwright)**) runs every test in this folder against the live site in both browsers:

- every night at 04:30 UTC;
- after every site deploy from a push to `main`;
- when a file in `e2e/` or `playwright.config.ts` changes (on a pull request too);
- by hand.

The HTML report is kept with each run as the artifact `playwright-report` (30 days) and the latest one is published at https://t605.github.io/TipCalculator/reports/playwright/ (on a pull request only the artifact is kept). On GitHub a failed test may be tried once more; the report then marks it as flaky.

To start it by hand:

1. Open the repository on GitHub and click the **Actions** tab.
2. In the list on the left click **UI tests (Playwright)**.
3. On the right click **Run workflow**, keep the branch `main` and click the green **Run workflow** button.
4. A new run appears in the list after a few seconds. Click it to watch: the job **playwright** shows every step, and the step **Run the UI tests** lists each test with a tick or a cross.
5. When it ends, the run's page has the report under **Artifacts** (`playwright-report`, a zip; unpack it and open `index.html`), and a few minutes later the same report is on the site link above.

## In VS Code

Install the extension **Playwright Test for VSCode** (by Microsoft): **Extensions** (Ctrl+Shift+X), search for Playwright, **Install**. Then the **Testing** panel (the flask icon on the left) lists every test with a play button, and you can set breakpoints in a test.

## Writing your own test

1. Copy `smoke.spec.ts` to a new file in `e2e/`, for example `tip.spec.ts`.
2. Rename the test and write the steps: `page.getByTestId('bill-input').fill('321.00')`, then `expect(page.getByTestId('total')).toHaveText('353.10')`.
3. Run only your file: `npx playwright test e2e/tip.spec.ts`.

The main README, section "Testing the web app", lists the rules to test against and shows how to make exchange rates predictable with `page.route()`.
