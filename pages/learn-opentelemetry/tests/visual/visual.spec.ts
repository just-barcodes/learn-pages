import { expect, test, type Page } from "@playwright/test";
import { SECTION_IDS } from "../../src/route";

// Visual regression test. It compares every section of the page with a committed
// baseline screenshot. Baselines come from the Playwright Docker image; see docs/visual-tests.md.
// The page shows one section at a time, chosen by the URL hash.

async function expectFontsLoaded(page: Page) {
  // Never compare, or save as a baseline, a page drawn with a fallback font.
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

    for (const id of SECTION_IDS) {
      test(`section ${id} matches the baseline screenshot`, async ({ page }) => {
        await page.goto(`/#${id}`, { waitUntil: "networkidle" });
        await expect(page.locator(`.toc a[href="#${id}"]`)).toHaveAttribute("aria-current", "page");
        await expectFontsLoaded(page);
        // A full-page screenshot shows the whole document, but not what an inner scroll container
        // hides. The section must not scroll inside, so such content fails the test.
        expect(await hiddenOverflow(page)).toEqual({ width: 0, height: 0 });
        await expect(page).toHaveScreenshot(`${colorScheme}-${id}.png`, { fullPage: true });
      });
    }

    // The Collector playground's verdict when the pipeline cannot start.
    test("the collector playground that refuses to start matches the baseline screenshot", async ({
      page,
    }) => {
      await page.goto("/#collector", { waitUntil: "networkidle" });
      await expectFontsLoaded(page);
      const figure = page.locator(".playground");
      await figure.getByRole("checkbox", { name: /^tail_sampling/ }).check();
      await figure.getByLabel("otlp_grpc/tempo").uncheck();
      await expect(figure.locator(".flow__error")).toContainText("refuses to start");
      await page.mouse.move(0, 0);
      await expect(figure).toHaveScreenshot(`${colorScheme}-playground-refused.png`);
    });
  });
}
