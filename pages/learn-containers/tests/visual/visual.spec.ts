import { expect, test, type Page } from "@playwright/test";
import { SECTIONS } from "../../src/logic/sections";

// Visual regression test. It compares every section of the page with a committed
// baseline screenshot. Baselines come from the Playwright Docker image; see docs/visual-tests.md.
// The page shows one section at a time, chosen by the URL hash.

async function expectFontsLoaded(page: Page) {
  // Never compare, or save as a baseline, a page drawn with a fallback font.
  // Also require at least one loaded face, so a page with no font faces at all fails.
  const fonts = await page.evaluate(async () => {
    await Promise.allSettled([...document.fonts].map((font) => font.load()));
    const faces = [...document.fonts];
    return {
      loaded: faces.filter((font) => font.status === "loaded").length,
      failed: faces.filter((font) => font.status === "error").map((font) => font.family),
    };
  });
  expect(fonts.failed).toEqual([]);
  expect(fonts.loaded).toBeGreaterThan(0);
}

/** How many pixels of content the page's scroll containers hide. Clipping by overflow: hidden is not measured. */
function hiddenOverflow(page: Page) {
  return page.evaluate(() => {
    let width = 0;
    let height = 0;
    for (const element of document.querySelectorAll<HTMLElement>("*")) {
      const style = getComputedStyle(element);
      const scrolls = (overflow: string) => overflow === "auto" || overflow === "scroll";
      if (scrolls(style.overflowX))
        width = Math.max(width, element.scrollWidth - element.clientWidth);
      if (scrolls(style.overflowY))
        height = Math.max(height, element.scrollHeight - element.clientHeight);
    }
    return { width, height };
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} colour scheme`, () => {
    test.use({ colorScheme });

    for (const { id } of SECTIONS) {
      test(`section ${id} matches the baseline screenshot`, async ({ page }) => {
        await page.goto(`/#${id}`, { waitUntil: "networkidle" });
        await expect(page.locator(`.tabs a[href="#${id}"]`)).toHaveAttribute(
          "aria-current",
          "page",
        );
        await expectFontsLoaded(page);
        expect(await hiddenOverflow(page)).toEqual({ width: 0, height: 0 });
        // The section heading takes focus on navigation; keep focus and hover out of the screenshot.
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
        await page.mouse.move(0, 0);
        await expect(page).toHaveScreenshot(`${colorScheme}-${id}.png`, { fullPage: true });
      });
    }
  });
}
