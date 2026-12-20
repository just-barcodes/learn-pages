import { expect, test } from '@playwright/test'

// Browser smoke test. A new page can copy this file and change HEADING.
const HEADING = 'Apache NiFi, from site to lakehouse'

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} colour scheme`, () => {
    test.use({ colorScheme })

    test('loads cleanly and shows its main heading', async ({ page }) => {
      const problems: string[] = []
      page.on('console', (msg) => {
        if (msg.type() === 'error') problems.push(`console error: ${msg.text()}`)
      })
      page.on('pageerror', (error) => problems.push(`uncaught error: ${error.message}`))
      page.on('requestfailed', (request) =>
        problems.push(`request failed: ${request.url()} (${request.failure()?.errorText})`),
      )
      page.on('response', (response) => {
        if (response.status() >= 400) problems.push(`HTTP ${response.status()}: ${response.url()}`)
      })

      await page.goto('/', { waitUntil: 'networkidle' })
      const prefersDark = await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches)
      expect(prefersDark).toBe(colorScheme === 'dark')
      await expect(page.getByRole('heading', { level: 1, name: HEADING })).toBeVisible()
      expect(problems).toEqual([])
    })
  })
}

test('the link-down interaction fills the queues and stops scheduling', async ({ page }) => {
  await page.goto('/#/canvas/link-down')
  await page.getByRole('button', { name: 'Link down six hours' }).click()
  const verdict = page.locator('.cv-verdict')
  await expect(verdict).toContainText('Back pressure')
  await expect(page.locator('.cv-proc.is-not-scheduled')).toHaveCount(3)
  await page.getByRole('button', { name: 'Restart NiFi' }).click()
  await expect(verdict).toContainText('NiFi restarted')
})

test('the guide highlights the map part of each section', async ({ page }) => {
  await page.goto('/#/guide/cluster')
  await expect(page.getByRole('heading', { level: 2, name: 'The central cluster' })).toBeVisible()
  await expect(page.locator('.gd-mapbox-part')).toHaveText('the central cluster')
  await page
    .getByRole('link', { name: /Choosing a tool/ })
    .last()
    .click()
  await expect(page.locator('.gd-mapbox-part')).toHaveText('the whole flow')
})

test('the guide runs the same link-down interaction', async ({ page }) => {
  await page.goto('/#/guide/link-down')
  await page.getByRole('button', { name: 'Link down six hours' }).click()
  await expect(page.locator('.gd-verdict')).toContainText('Back pressure')
  await expect(page.locator('tr.is-not-scheduled')).toHaveCount(3)
})
