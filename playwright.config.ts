import { defineConfig, devices } from '@playwright/test'

// UI tests for the site (folder e2e/). By default they run against the live site; to test your
// local copy, start it with `npm run dev` and run: $env:BASE_URL="http://localhost:5173/"; npx playwright test
// (PowerShell). The address must end with a slash, so page.goto('./') opens the app.
const baseURL = process.env.BASE_URL || 'https://t605.github.io/TipCalculator/'

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  // On GitHub the 'github' reporter also marks failed tests in the run's summary.
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    // The app is a PWA. Blocking its service worker lets page.route() see every request.
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop-chrome', use: { ...devices['Desktop Chrome'] } },
    // The app is made for phones first; Pixel 7 is Playwright's closest preset to a Galaxy A56
    // (Android, Chrome, about 412 px wide).
    { name: 'mobile-android', use: { ...devices['Pixel 7'] } },
  ],
})
