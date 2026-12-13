// document.fonts runs in the page. This workspace is otherwise Node-only, so add the DOM types here.
/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
import { expect, test } from "@playwright/test";

// Visual regression test. It compares the whole page with a committed baseline
// screenshot. Baselines come from the Playwright Docker image; see docs/visual-tests.md.
for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} colour scheme`, () => {
    test.use({ colorScheme });

    test("matches the baseline screenshot", async ({ page }) => {
      await page.goto("/", { waitUntil: "networkidle" });
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      // Never compare, or save as a baseline, a page drawn with a fallback font.
      const failedFonts = await page.evaluate(async () => {
        // Load every face, also those used only below the fold, before reading the statuses.
        await Promise.allSettled([...document.fonts].map((font) => font.load()));
        return [...document.fonts].filter((font) => font.status === "error").map((font) => font.family);
      });
      expect(failedFonts).toEqual([]);
      await expect(page).toHaveScreenshot(`${colorScheme}.png`, { fullPage: true });
    });
  });
}
