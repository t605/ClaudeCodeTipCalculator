import { test, expect } from '@playwright/test'

// The first test: the page opens and shows the app. Copy this file to start your own tests.
test('the page opens with the title, the logo and the version', async ({ page }) => {
  await page.goto('./')

  await expect(page).toHaveTitle('Tip Calculator')
  await expect(page.getByTestId('app-title')).toHaveText('Tip Calculator')
  await expect(page.getByTestId('logo')).toBeVisible()
  await expect(page.getByTestId('app-version')).toHaveText(/^Version \d+\.\d+\.\d+$/)
})
