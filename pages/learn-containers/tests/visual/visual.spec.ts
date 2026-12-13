import { expect, test } from "@playwright/test";

// Visual regression test. It compares each mockup direction in light and dark, one
// full-page screenshot per direction and colour scheme, with a committed baseline. Baselines come from the Playwright Docker image;
// see docs/visual-tests.md.
const DIRECTIONS = ["terminal", "stack", "manual"];

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} colour scheme`, () => {
    test.use({ colorScheme });

    for (const id of DIRECTIONS) {
      test(`direction ${id} matches the baseline screenshot`, async ({ page }) => {
        await page.goto(`/#${id}`, { waitUntil: "networkidle" });
        await expect(page.locator(`a[href="#${id}"]`)).toHaveAttribute("aria-current", "page");
        await expect(
          page.getByRole("heading", { level: 1, name: "Containers under the hood" }),
        ).toBeVisible();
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
        await expect(page).toHaveScreenshot(`${colorScheme}-${id}.png`, { fullPage: true });
      });
    }
  });
}
