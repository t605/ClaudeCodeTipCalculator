import { test, expect } from '@playwright/test'

test('total 110.00 USD converts to 385.00 ILS at a fake rate of 3.5', async ({ page }) => {
  // Mock: answer the site's rates request with our own fixed rates
  await page.route('**/rates?**', async (route) => {
    const url = new URL(route.request().url())
    const base = url.searchParams.get('base')!
    const quotes = url.searchParams.get('quotes')!.split(',')
    const fake: Record<string, number> = { ILS: 3.5, EUR: 0.9 }
    await route.fulfill({
      json: { base, rates: quotes.map((q) => ({ quote: q, rate: fake[q] ?? 1, date: '2026-12-19' })) },
    })
  })

  await page.goto('./')
  await page.getByTestId('bill-input').fill('100')
  await page.getByTestId('tip-input').fill('10')

  await page.getByTestId('convert-select').selectOption('ILS')

  await expect(page.getByTestId('converted-total')).toHaveText('385.00')
})

//My Exercise test
test('total 110.00 USD converts to 99.00 EUR at a fake rate of 0.9', async ({ page }) => {
  // Mock: answer the site's rates request with our own fixed rates
  await page.route('**/rates?**', async (route) => {
    const url = new URL(route.request().url())
    const base = url.searchParams.get('base')!
    const quotes = url.searchParams.get('quotes')!.split(',')
    const fake: Record<string, number> = { ILS: 3.5, EUR: 0.9 }
    await route.fulfill({
      json: { base, rates: quotes.map((q) => ({ quote: q, rate: fake[q] ?? 1, date: '2026-12-19' })) },
    })
  })

  await page.goto('./')
  await page.getByTestId('bill-input').fill('100')
  await page.getByTestId('tip-input').fill('10')

  await page.getByTestId('convert-select').selectOption('EUR')

  await expect(page.getByTestId('converted-total')).toHaveText('99,00')
})

//My Exercise test 2.Split between 2 persons with conversion

test('total 110.00 USD converts to 99.00 EUR at a fake rate of 0.9 and splitted between 2 persons', async ({ page }) => {
  // Mock: answer the site's rates request with our own fixed rates
  await page.route('**/rates?**', async (route) => {
    const url = new URL(route.request().url())
    const base = url.searchParams.get('base')!
    const quotes = url.searchParams.get('quotes')!.split(',')
    const fake: Record<string, number> = { ILS: 3.5, EUR: 0.9 }
    await route.fulfill({
      json: { base, rates: quotes.map((q) => ({ quote: q, rate: fake[q] ?? 1, date: '2026-12-19' })) },
    })
  })

  await page.goto('./')
  await page.getByTestId('bill-input').fill('100')
  await page.getByTestId('tip-input').fill('10')

  await page.getByTestId('convert-select').selectOption('EUR')

  await expect(page.getByTestId('converted-total')).toHaveText('99,00')
  
  await page.getByTestId('split-toggle').click()
  await page.getByTestId('people-input').fill('2')
  await expect(page.getByTestId('converted-per-person')).toHaveText('49,50')
  
})

