import { expect, test } from '@playwright/test';

// Visual regression test. It compares the whole page with a committed baseline
// screenshot. Baselines come from the Playwright Docker image; see docs/visual-tests.md.
for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} colour scheme`, () => {
    test.use({ colorScheme });

    test('matches the baseline screenshot', async ({ page }) => {
      // The hero animation runs on a timer. Pause the page clock before loading so the
      // animation stays at its first frame. The date is arbitrary; the pause only has
      // to come after the install time.
      await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
      await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'));
      await page.goto('/', { waitUntil: 'networkidle' });
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
      // Never compare, or save as a baseline, a page drawn with a fallback font.
      // The fonts come from a Google Fonts stylesheet. If that request fails, no font
      // face exists at all, so also require at least one loaded face.
      const fonts = await page.evaluate(async () => {
        // Load every face, also those used only below the fold, before reading the statuses.
        await Promise.allSettled([...document.fonts].map((font) => font.load()));
        const faces = [...document.fonts];
        return {
          loaded: faces.filter((font) => font.status === 'loaded').length,
          failed: faces
            .filter((font) => font.status === 'error')
            .map((font) => font.family),
        };
      });
      expect(fonts.failed).toEqual([]);
      expect(fonts.loaded).toBeGreaterThan(0);
      await expect(page).toHaveScreenshot(`${colorScheme}.png`, { fullPage: true });
    });
  });
}
