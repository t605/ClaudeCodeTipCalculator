import { test, expect } from '@playwright/test'

test('bill 100 and tip 10% give total 110.00', async ({ page }) => {
  await page.goto('./')

  await page.getByTestId('bill-input').fill('100')
  await page.getByTestId('tip-input').fill('10')

  await expect(page.getByTestId('tip-amount')).toHaveText('10.00')
  await expect(page.getByTestId('total')).toHaveText('110.00')
})

// My exrecise tests
test('bill 1,234.50 and tip 10% give total 1357.95', async ({ page }) => {
  await page.goto('./')

  await page.getByTestId('bill-input').fill('1234.50') //Write as usual
  await page.getByTestId('tip-input').fill('10')

  await expect(page.getByTestId('tip-amount')).toHaveText('123.45')
  await expect(page.getByTestId('total')).toHaveText('1,357.95') //always use semicolon for the result
})

test('split 110.00 between 2 people gives 55.00 each', async ({ page }) => {
  await page.goto('./')

  await page.getByTestId('bill-input').fill('100')
  await page.getByTestId('tip-input').fill('10')

  // Splitting is closed at the start
  await expect(page.getByTestId('split-body')).toBeHidden()

  await page.getByTestId('split-toggle').click()
  await expect(page.getByTestId('split-body')).toBeVisible()

  await page.getByTestId('people-input').fill('2')

  await expect(page.getByTestId('tip-per-person')).toHaveText('5.00')
  await expect(page.getByTestId('total-per-person')).toHaveText('55.00')
})

//My excersise tests
test('split 1234.50 between 3 people gives 452.65 each', async ({ page }) => {
  await page.goto('./')

  await page.getByTestId('bill-input').fill('1234.50')
  await page.getByTestId('tip-input').fill('10')

  // Splitting is closed at the start
  await expect(page.getByTestId('split-body')).toBeHidden()

  await page.getByTestId('split-toggle').click()
  await expect(page.getByTestId('split-body')).toBeVisible()

  await page.getByTestId('people-input').fill('3')

  await expect(page.getByTestId('tip-per-person')).toHaveText('41.15')
  await expect(page.getByTestId('total-per-person')).toHaveText('452.65')
})

test('tip 150% shows an error', async ({ page }) => {
  await page.goto('./')

  // No error at the start
  await expect(page.getByTestId('tip-error')).toBeHidden()

  await page.getByTestId('bill-input').fill('100')
  await page.getByTestId('tip-input').fill('150')

  await expect(page.getByTestId('tip-error')).toBeVisible()
  await expect(page.getByTestId('tip-error')).toHaveText('Tip must be from 0 to 100%')
})

// My exersice -Negative test

test('6 people shows an error', async ({ page }) => {
  await page.goto('./')

  // No error at the start
  await expect(page.getByTestId('people-error')).toBeHidden()

  await page.getByTestId('split-toggle').click()
  await page.getByTestId('people-input').fill('6')

  await expect(page.getByTestId('people-error')).toBeVisible()
  await expect(page.getByTestId('people-error')).toHaveText('Number of people must be from 1 to 5')
})

// Clear all changes exersice
test('clear all changes empties the fields and closes splitting', async ({ page }) => {
  await page.goto('./')

  await page.getByTestId('bill-input').fill('100')
  await page.getByTestId('tip-input').fill('10')
  await page.getByTestId('split-toggle').click()
  await expect(page.getByTestId('split-body')).toBeVisible()

  // Clear all changes
  await page.getByTestId('clear-button').click()

  await expect(page.getByTestId('bill-input')).toHaveValue('')
  await expect(page.getByTestId('tip-input')).toHaveValue('')
  await expect(page.getByTestId('tip-amount')).toHaveText('0.00')
  await expect(page.getByTestId('total')).toHaveText('0.00')
  await expect(page.getByTestId('split-body')).toBeHidden()
})