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

test('FN-62: when sharing and copying both fail, the app says Could not share', async ({ page }) => {
  // Before the page loads: share and copy both throw an error
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {
      value: async () => { throw new Error('share failed') },
    })
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async () => { throw new Error('copy failed') } },
    })
  })

  await page.goto('./')
  await page.getByTestId('bill-input').fill('100')
  await page.getByTestId('tip-input').fill('10')

  await page.getByTestId('share-button').click()

  await expect(page.getByTestId('share-note')).toHaveText('Could not share')
})

//FN-61

test('FN-61: closing the share sheet shows no message', async ({ page }) => {
  // Before the page loads: share and copy both throw an error
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {
      value: async () => { throw new DOMException('closed', 'AbortError') },
    })
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async () => { throw new Error('copy failed') } },
    })
  })

  await page.goto('./')
  await page.getByTestId('bill-input').fill('100')
  await page.getByTestId('tip-input').fill('10')

  await page.getByTestId('share-button').click()

  await expect(page.getByTestId('share-note')).toHaveText('')
})

