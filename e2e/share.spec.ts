import { test, expect } from '@playwright/test'

test('share copies the result text', async ({ page }) => {
  // Before the page loads: no share window, and catch what is copied
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined })
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (text: string) => { (window as any).copied = text } },
    })
  })

  await page.goto('./')
  await page.getByTestId('bill-input').fill('100')
  await page.getByTestId('tip-input').fill('10')

  await page.getByTestId('share-button').click()

  await expect(page.getByTestId('share-note')).toHaveText('Copied to clipboard')

  const copied = await page.evaluate(() => (window as any).copied)
  expect(copied).toBe('Bill 100 USD, tip 10%: tip 10.00, total 110.00 USD. Split between 1: 110.00 USD each.')
})


