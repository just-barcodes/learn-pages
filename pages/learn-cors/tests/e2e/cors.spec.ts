import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const HEADING = 'Cross-Origin Resource Sharing (CORS)'
const sidebar = (page: Page) => page.getByRole('navigation', { name: 'Sections' })

test('sidebar links switch sections, update the hash and work with Back', async ({ page }) => {
  await page.goto('/')
  await expect(sidebar(page).getByRole('link', { name: /What is CORS/ })).toHaveAttribute('aria-current', 'page')

  await sidebar(page)
    .getByRole('link', { name: /Request flow/ })
    .click()
  await expect(page).toHaveURL(/#flow$/)
  await expect(page.getByRole('heading', { level: 2, name: 'How a request actually flows' })).toBeVisible()
  await expect(sidebar(page).getByRole('link', { name: /Request flow/ })).toHaveAttribute('aria-current', 'page')

  await page.goBack()
  await expect(page.getByRole('heading', { level: 1, name: HEADING })).toBeVisible()
})

test('a deep link opens its section', async ({ page }) => {
  await page.goto('/#gotchas')
  await expect(sidebar(page).getByRole('link', { name: /Common gotchas/ })).toHaveAttribute('aria-current', 'page')
})

test('opening an unknown hash shows the first section', async ({ page }) => {
  await page.goto('/#nope')
  await expect(page.getByRole('heading', { level: 1, name: HEADING })).toBeVisible()
  await expect(sidebar(page).getByRole('link', { name: /What is CORS/ })).toHaveAttribute('aria-current', 'page')
})

test('request flow steps through a scenario and resets on a new one', async ({ page }) => {
  await page.goto('/#flow')
  const prev = page.getByRole('button', { name: 'Prev' })
  const next = page.getByRole('button', { name: 'Next' })

  await expect(page.getByText('1 / 4')).toBeVisible()
  await expect(prev).toBeDisabled()
  for (let i = 0; i < 3; i++) await next.click()
  await expect(page.getByText('4 / 4')).toBeVisible()
  await expect(next).toBeDisabled()
  await expect(page.getByText('Browser checks ACAO: match')).toBeVisible()
  await prev.click()
  await expect(page.getByText('3 / 4')).toBeVisible()
  await expect(next).toBeEnabled()

  const preflightedPutTab = page.getByRole('tab', { name: 'Preflighted PUT' })
  await preflightedPutTab.click()
  await expect(preflightedPutTab).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText('1 / 6')).toBeVisible()

  await page.getByRole('button', { name: 'Go to step 3' }).click()
  await expect(page.getByText('3 / 6')).toBeVisible()
  await expect(page.getByText('Server approves the preflight')).toBeVisible()
})

test('playground verdict follows the request and the response headers', async ({ page }) => {
  await page.goto('/#headers')
  const toggle = (name: string) => page.getByRole('button', { name: new RegExp(`^${name}`) })
  const readable = page.getByText('Response is readable')
  const blocked = page.getByText('Blocked by CORS')

  await expect(readable).toBeVisible()

  await page.getByRole('button', { name: 'PUT', exact: true }).click()
  await expect(blocked).toBeVisible()
  await expect(page.getByText('Access-Control-Allow-Methods is missing')).toBeVisible()

  await toggle('Access-Control-Allow-Methods').click()
  await toggle('Access-Control-Allow-Headers').click()
  await expect(readable).toBeVisible()
  await expect(page.getByText('preflight passed → request sent')).toBeVisible()

  await toggle('Include credentials').click()
  await expect(blocked).toBeVisible()
  await toggle('Access-Control-Allow-Credentials').click()
  await expect(readable).toBeVisible()

  // Allow-Origin cycles: exact origin → "*" → not sent.
  await toggle('Access-Control-Allow-Origin').click()
  await expect(blocked).toBeVisible()
  await expect(page.getByText('It must echo the exact origin')).toBeVisible()
  await toggle('Access-Control-Allow-Origin').click()
  await expect(page.getByText('no Access-Control-Allow-Origin header')).toBeVisible()
})

test('without a stored choice the theme follows the system setting', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-theme', 'light')

  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(html).toHaveAttribute('data-theme', 'dark')
})

test('theme toggle switches the theme and remembers it', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-theme', 'light')

  await page.getByRole('button', { name: 'Switch to dark theme' }).click()
  await expect(html).toHaveAttribute('data-theme', 'dark')

  await page.reload()
  await expect(html).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('button', { name: 'Switch to light theme' })).toBeVisible()
})

test('playground buttons expose their pressed state', async ({ page }) => {
  await page.goto('/#headers')
  await expect(page.getByRole('button', { name: 'GET', exact: true, pressed: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'PUT', exact: true, pressed: false })).toBeVisible()
  await page.getByRole('button', { name: 'PUT', exact: true }).click()
  await expect(page.getByRole('button', { name: 'PUT', exact: true, pressed: true })).toBeVisible()

  for (const name of [
    'Include credentials',
    'Access-Control-Allow-Methods',
    'Access-Control-Allow-Headers',
    'Access-Control-Allow-Credentials',
  ]) {
    const row = page.getByRole('button', { name: new RegExp(`^${name}`) })
    await expect(row).toHaveAttribute('aria-pressed', 'false')
    await row.click()
    await expect(row).toHaveAttribute('aria-pressed', 'true')
  }
})

test('playground verdict is a polite live region', async ({ page }) => {
  await page.goto('/#headers')
  const readableVerdict = page.locator('[aria-live="polite"]', { hasText: 'Response is readable' })
  await expect(readableVerdict).toBeVisible()
  await page.getByRole('button', { name: 'PUT', exact: true }).click()
  await expect(readableVerdict).toHaveCount(0)
  await expect(page.locator('[aria-live="polite"]', { hasText: 'Blocked by CORS' })).toBeVisible()
})
