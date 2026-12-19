import { expect, test, type Page } from '@playwright/test'
import { SECTIONS } from '../../src/sections'

// Visual regression test. Baselines come from the Playwright Docker image; see docs/visual-tests.md.
// The page shows one section at a time, chosen by the URL hash, so it takes one screenshot per
// section. Wide tables scroll inside their own frame; the viewport grows until none overflows.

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

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} colour scheme`, () => {
    test.use({ colorScheme })

    for (const { id } of SECTIONS) {
      test(`section ${id} matches the baseline screenshot`, async ({ page }) => {
        await page.goto(`/#/${id}`, { waitUntil: 'networkidle' })
        await expect(page.locator(`nav a[href="#/${id}"]`)).toHaveAttribute('aria-current', 'page')
        await expectFontsLoaded(page)
        // Grow the viewport, and lift the main column's width cap, until no table or code block
        // scrolls sideways, so the screenshot shows everything a reader can scroll to.
        if ((await hiddenWidth(page)) > 0) {
          await page.addStyleTag({ content: '.main { max-width: none !important; }' })
          for (let i = 0; i < 5; i += 1) {
            const extra = await hiddenWidth(page)
            if (extra === 0) break
            const { width, height } = page.viewportSize()!
            await page.setViewportSize({ width: width + extra, height })
          }
          expect(await hiddenWidth(page)).toBe(0)
        }
        await page.mouse.move(0, 0)
        await expect(page).toHaveScreenshot(`${colorScheme}-${id}.png`, { fullPage: true })
      })
    }

    test('the phone layout of the opening matches the baseline screenshot', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      const firstSectionId = SECTIONS[0].id
      await page.goto(`/#/${firstSectionId}`, { waitUntil: 'networkidle' })
      await expect(page.locator(`nav a[href="#/${firstSectionId}"]`)).toHaveAttribute('aria-current', 'page')
      await expectFontsLoaded(page)
      await expect(page).toHaveScreenshot(`${colorScheme}-phone-${firstSectionId}.png`, { fullPage: true })
    })
  })
}
