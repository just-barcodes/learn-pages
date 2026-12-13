import { expect, test, type Page } from '@playwright/test'
import { navItems } from '../../src/data/cors'

// Visual regression test. It compares every section of the page with a committed
// baseline screenshot. Baselines come from the Playwright Docker image; see docs/visual-tests.md.
// The page shows one section at a time, chosen by the URL hash.

async function expectFontsLoaded(page: Page) {
  // Never compare, or save as a baseline, a page drawn with a fallback font.
  // The fonts come from a Google Fonts stylesheet. If that request fails, no font
  // face exists at all, so also require at least one loaded face.
  const fonts = await page.evaluate(async () => {
    // Load every face, also those used only below the fold, before reading the statuses.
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

/** How many pixels of content the page's scroll containers hide. Clipping by overflow: hidden is not measured. */
function hiddenOverflow(page: Page) {
  return page.evaluate(() => {
    let width = 0
    let height = 0
    for (const element of document.querySelectorAll<HTMLElement>('*')) {
      const style = getComputedStyle(element)
      const scrolls = (overflow: string) => overflow === 'auto' || overflow === 'scroll'
      if (scrolls(style.overflowX)) width = Math.max(width, element.scrollWidth - element.clientWidth)
      if (scrolls(style.overflowY)) height = Math.max(height, element.scrollHeight - element.clientHeight)
    }
    return { width, height }
  })
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} colour scheme`, () => {
    test.use({ colorScheme })

    for (const { id } of navItems) {
      test(`section ${id} matches the baseline screenshot`, async ({ page }) => {
        await page.goto(`/#${id}`, { waitUntil: 'networkidle' })
        await expect(page.locator(`a[href="#${id}"]`)).toHaveAttribute('aria-current', 'page')
        await expectFontsLoaded(page)
        // A full-page screenshot shows the whole document, but not what an inner scroll container
        // hides. The section must not scroll inside, so such content fails the test.
        expect(await hiddenOverflow(page)).toEqual({ width: 0, height: 0 })
        await expect(page).toHaveScreenshot(`${colorScheme}-${id}.png`, { fullPage: true })
      })
    }

    // One blocked verdict, to catch styling regressions in the playground. The e2e
    // tests cover the other playground states.
    test('the playground with a blocked request matches the baseline screenshot', async ({ page }) => {
      await page.goto('/#headers', { waitUntil: 'networkidle' })
      await expectFontsLoaded(page)
      await page.getByRole('button', { name: 'PUT', exact: true }).click()
      await expect(page.getByText('Blocked by CORS')).toBeVisible()
      // Keep hover styles out of the screenshot.
      await page.mouse.move(0, 0)
      await expect(page.locator('#playground')).toHaveScreenshot(`${colorScheme}-playground-blocked.png`)
    })
  })
}
