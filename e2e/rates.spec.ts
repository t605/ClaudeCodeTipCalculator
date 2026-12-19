import { test, expect } from '@playwright/test'

// Helper: answer a rates request with fixed fake rates (1 USD = 3.5 ILS, 0.9 EUR, others 1)
async function fakeRates(route: any) {
  const url = new URL(route.request().url())
  const base = url.searchParams.get('base')!
  const quotes = url.searchParams.get('quotes')!.split(',')
  const fake: Record<string, number> = { ILS: 3.5, EUR: 0.9 }
  await route.fulfill({
    json: { base, rates: quotes.map((q: string) => ({ quote: q, rate: fake[q] ?? 1, date: '2026-12-19' })) },
  })
}

test('FN-53: no rates and none saved shows an error and Try again', async ({ page }) => {
  // Break every rates request: the API and the Frankfurter fallback
  await page.route('**/rates?**', (route) => route.abort())

  await page.goto('./')
  await page.getByTestId('bill-input').fill('321.00')
  await page.getByTestId('tip-input').fill('10')
  await page.getByTestId('convert-select').selectOption('ILS')

  await expect(page.getByTestId('rates-note')).toHaveText(
    'Exchange rates are unavailable. Check the internet connection.'
  )
  await expect(page.getByTestId('rates-retry')).toBeVisible()
  await expect(page.getByTestId('rates-retry')).toHaveText('Try again')
})

//Упражнение: FN-54, Try again

test('FN-54: Try again loads the rates after an error', async ({ page }) => {
  let fail = true

  await page.route('**/rates?**', async (route) => {
    if (fail) {
      await route.abort()
      return
    }
    const url = new URL(route.request().url())
    const base = url.searchParams.get('base')!
    const quotes = url.searchParams.get('quotes')!.split(',')
    const fake: Record<string, number> = { ILS: 3.5, EUR: 0.9 }
    await route.fulfill({
      json: { base, rates: quotes.map((q) => ({ quote: q, rate: fake[q] ?? 1, date: '2026-12-19' })) },
    })
  })

  await page.goto('./')
  await page.getByTestId('bill-input').fill('321.00')
  await page.getByTestId('tip-input').fill('10')
  await page.getByTestId('convert-select').selectOption('ILS')
  await expect(page.getByTestId('rates-retry')).toBeVisible()

  fail = false
  await page.getByTestId('rates-retry').click()

  await expect(page.getByTestId('rates-retry')).toBeHidden()
  await expect(page.getByTestId('converted-total')).toHaveText('1,235.85')
})

test('FN-55: a bad rate answer shows the error', async ({ page }) => {
  await page.route('**/rates?**', (route) =>
    route.fulfill({ json: { base: 'USD', rates: [{ quote: 'ILS', rate: -5, date: '2026-12-19' }] } })
  )
  await page.goto('./')
  await page.getByTestId('bill-input').fill('321.00')
  await page.getByTestId('tip-input').fill('10')
  await page.getByTestId('convert-select').selectOption('ILS')

  await expect(page.getByTestId('rates-note')).toHaveText('Exchange rates are unavailable. Check the internet connection.')
})

test('FN-50: while rates load, the line says Loading exchange rates', async ({ page }) => {
  await page.route('**/rates?**', async (route) => {
    await new Promise((r) => setTimeout(r, 2000)) // wait 2 seconds
    await fakeRates(route)
  })
  await page.goto('./')
  await page.getByTestId('bill-input').fill('321.00')
  await page.getByTestId('tip-input').fill('10')
  await page.getByTestId('convert-select').selectOption('ILS')

  await expect(page.getByTestId('rates-note')).toHaveText('Loading exchange rates…')
  await expect(page.getByTestId('converted-total')).toHaveText('1,235.85')
})

test('FN-51: rates are downloaded only once a day', async ({ page }) => {
  let calls = 0
  await page.route('**/rates?**', async (route) => {
    calls++ // count each request
    await fakeRates(route)
  })
  await page.goto('./')
  await page.getByTestId('convert-select').selectOption('ILS')
  await expect(page.getByTestId('rates-note')).toContainText('rates of 2026-12-19')

  await page.reload()
  await page.getByTestId('convert-select').selectOption('ILS')
  await expect(page.getByTestId('rates-note')).toContainText('rates of 2026-12-19')

  expect(calls).toBe(1)
})

test('FN-52: offline with saved rates shows offline, saved rates of', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tip-calculator:rates', JSON.stringify({
      fetchedOn: '2026-12-18',
      rates: { base: 'USD', date: '2026-12-18', source: 'api',
        per: { USD: 1, ILS: 3.5, EUR: 0.9, GBP: 1, PLN: 1, CZK: 1, HUF: 1, CHF: 1 } },
    }))
  })
  await page.route('**/rates?**', (route) => route.abort())

  await page.goto('./')
  await page.getByTestId('bill-input').fill('321.00')
  await page.getByTestId('tip-input').fill('10')
  await page.getByTestId('convert-select').selectOption('ILS')

  await expect(page.getByTestId('rates-note')).toContainText('offline, saved rates of 2026-12-18')
  await expect(page.getByTestId('converted-total')).toHaveText('1,235.85')
})