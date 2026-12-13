import { expect, test, type Page } from "@playwright/test";

// Visual regression test. It compares the page with committed baseline screenshots.
// Baselines come from the Playwright Docker image; see docs/visual-tests.md.

async function expectFontsLoaded(page: Page) {
  // Never compare, or save as a baseline, a page drawn with a fallback font.
  // The fonts are @fontsource imports. If they stop applying, no font face exists
  // at all, so also require at least one loaded face.
  const fonts = await page.evaluate(async () => {
    // Load every face, also those used only below the fold, before reading the statuses.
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

// Time for the full-page screenshot with every panel unscrolled to settle.
const TALL_SCREENSHOT_TIMEOUT_MS = 20_000;
// Budget for the whole test: setup, resize passes and the screenshot timeout, with room to spare.
const TALL_SCREENSHOT_TEST_TIMEOUT_MS = 60_000;

// Widening can change the height the page needs, so allow a few passes.
const MAX_VIEWPORT_GROWTH_PASSES = 5;

/** How many viewport pixels the scrolled-away content of the page's scroll containers needs. */
function hiddenOverflow(page: Page) {
  return page.evaluate(() => {
    let width = 0;
    let height = 0;
    for (const element of document.querySelectorAll<HTMLElement>("*")) {
      // Content inside a closed <details> is reached by interaction, so it does not count.
      if (!element.checkVisibility()) continue;
      const style = getComputedStyle(element);
      const scrolls = (overflow: string) => overflow === "auto" || overflow === "scroll";
      if (scrolls(style.overflowX))
        width = Math.max(width, element.scrollWidth - element.clientWidth);
      if (scrolls(style.overflowY)) {
        height = Math.max(height, element.scrollHeight - element.clientHeight);
      }
    }
    return { width, height };
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} colour scheme`, () => {
    test.use({ colorScheme });

    test.beforeEach(async ({ page }) => {
      await page.goto("/", { waitUntil: "networkidle" });
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      await expectFontsLoaded(page);
    });

    test("matches the baseline screenshot", async ({ page }) => {
      await expect(page).toHaveScreenshot(`${colorScheme}.png`, { fullPage: true });
    });

    // The page scrolls as one document, but the playground controls and the contents scroll
    // inside their own boxes when the viewport is short, and tables scroll sideways on narrow
    // screens. Grow the viewport until no scroll container overflows.
    // Content clipped by overflow: hidden is not measured.
    test("matches the baseline screenshot with every panel unscrolled", async ({ page }) => {
      test.setTimeout(TALL_SCREENSHOT_TEST_TIMEOUT_MS);
      for (let pass = 0; pass < MAX_VIEWPORT_GROWTH_PASSES; pass++) {
        const overflow = await hiddenOverflow(page);
        if (overflow.width === 0 && overflow.height === 0) break;
        // Widen first: a wider layout can need less height.
        const viewport = page.viewportSize()!;
        await page.setViewportSize({
          width: viewport.width + overflow.width,
          height: viewport.height + (overflow.width === 0 ? overflow.height : 0),
        });
      }
      expect(await hiddenOverflow(page)).toEqual({ width: 0, height: 0 });
      // Let the browser paint the resized page before the first capture.
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      // In the CI image the page is about 21,900 px tall here. With the default 5 s timeout,
      // CI took only two captures, which differed in the sequence diagram's dashed arrows, so no
      // third capture could match the second. Two CI runs then produced identical images.
      await expect(page).toHaveScreenshot(`${colorScheme}-all.png`, {
        fullPage: true,
        timeout: TALL_SCREENSHOT_TIMEOUT_MS,
      });
    });

    // One open verdict with its fallback list and report, to catch styling regressions in
    // the playground rows. The e2e tests cover the other playground states.
    test("matches the baseline screenshot with a blocked row open", async ({ page }) => {
      const row = page.locator('[data-resource="xss-inline"]');
      await row.locator("summary").click();
      await expect(row.getByText('"type": "csp-violation"')).toBeVisible();
      // Keep hover and focus styles out of the screenshot.
      await page.mouse.move(0, 0);
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await expect(row).toHaveScreenshot(`${colorScheme}-blocked-row.png`);
    });
  });
}
