import { expect, test, type Page } from '@playwright/test'
import { PHONE } from '../viewports'

// Visual regression test. Baselines come from the Playwright Docker image; see docs/visual-tests.md.
// The page scrolls as one document, so a full-page screenshot per theme covers it as a reader first sees it.
// Wide tables and the lineage graph scroll inside their own frames, so a second screenshot grows the
// viewport until none of them hides anything. The phone layout gets its own screenshot; the
// e2e tests in tests/e2e run at phone width too and read what its frames and panes hide.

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

/** How many pixels of content the page's scroll containers hide sideways. */
function hiddenWidth(page: Page) {
  return page.evaluate(() => {
    let width = 0
    for (const element of document.querySelectorAll<HTMLElement>('*')) {
      const { overflowX } = getComputedStyle(element)
      if (overflowX === 'auto' || overflowX === 'scroll') {
        width = Math.max(width, element.scrollWidth - element.clientWidth)
      }
    }
    return width
  })
}

async function open(page: Page) {
  await page.goto('/', { waitUntil: 'networkidle' })
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expectFontsLoaded(page)
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} colour scheme`, () => {
    test.use({ colorScheme })

    test('the page matches the baseline screenshot', async ({ page }) => {
      await open(page)
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`${colorScheme}.png`, { fullPage: true })
    })

    test('with every scrolling frame shown in full, the page matches the baseline screenshot', async ({ page }) => {
      await open(page)
      for (let i = 0; i < 5; i += 1) {
        const extra = await hiddenWidth(page)
        if (extra === 0) break
        const { width, height } = page.viewportSize()!
        await page.setViewportSize({ width: width + extra, height })
      }
      expect(await hiddenWidth(page)).toBe(0)
      await page.mouse.move(0, 0)
      await expect(page).toHaveScreenshot(`${colorScheme}-all.png`, { fullPage: true })
    })

    test.describe('phone', () => {
      test.use({ viewport: PHONE, hasTouch: true, isMobile: true })

      test('the phone layout matches the baseline screenshot', async ({ page }) => {
        await open(page)
        await expect(page).toHaveScreenshot(`${colorScheme}-phone.png`, { fullPage: true })
      })
    })
  })
}
