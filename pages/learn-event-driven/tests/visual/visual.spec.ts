import { expect, test, type Page } from '@playwright/test'
import { SECTIONS } from '../../src/content'

// Visual regression test. Baselines come from the Playwright Docker image; see docs/visual-tests.md.
// The mockup shows one direction at a time, chosen by the URL hash. Lanes shows everything on one
// page; dispatch shows one section at a time, so it gets one per section; ledger has a guide and a
// reference route.
const PAGES = [
  { hash: 'lanes', name: 'lanes' },
  ...SECTIONS.map((s) => ({ hash: `dispatch/${s.id}`, name: `dispatch-${s.id}` })),
  { hash: 'ledger', name: 'ledger' },
  { hash: 'ledger/reference', name: 'ledger-reference' },
]

async function expectFontsLoaded(page: Page) {
  // Never compare, or save as a baseline, a page drawn with a fallback font.
  const fonts = await page.evaluate(async () => {
    await Promise.allSettled([...document.fonts].map((font) => font.load()))
    const faces = [...document.fonts]
    return {
      loaded: faces.filter((font) => font.status === 'loaded').length,
      failed: faces.filter((font) => font.status === 'error').map((font) => font.family),
    }
  })
  expect(fonts.failed).toEqual([])
  expect(fonts.loaded).toBeGreaterThan(0)
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} colour scheme`, () => {
    test.use({ colorScheme })

    for (const { hash, name } of PAGES) {
      test(`${name} matches the baseline screenshot`, async ({ page }) => {
        await page.goto(`/#/${hash}`, { waitUntil: 'networkidle' })
        const direction = hash.split('/')[0]
        await expect(page.locator(`a[href="#/${direction}"]`).first()).toHaveAttribute('aria-current', 'page')
        await expectFontsLoaded(page)
        await expect(page).toHaveScreenshot(`${colorScheme}-${name}.png`, { fullPage: true })
      })
    }
  })
}
