import { expect, test, type Page } from "@playwright/test";
import { PHONE } from "../viewports";

// Visual regression test. It compares the page with committed baseline screenshots.
// Baselines come from the Playwright Docker image; see docs/visual-tests.md.

async function expectModalOpened(page: Page) {
  // Without this wait, the screenshot sometimes caught the modal mid fade-in.
  const overlay = page.locator(".modal-overlay");
  await expect(overlay).toHaveCSS("opacity", "1");
  await expect(page.locator(".modal-panel")).toHaveCSS("opacity", "1");
  // Finished animations with fill "both" stay in getAnimations(), so wait until none still runs.
  await expect
    .poll(() =>
      overlay.evaluate((element) =>
        element
          .getAnimations({ subtree: true })
          .every((animation) => animation.playState === "finished"),
      ),
    )
    .toBe(true);
}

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

async function expectConnectorsSettled(page: Page) {
  // Nodes pop in with a transform animation, and the connectors are redrawn when it ends.
  // Wait for that redraw, so no screenshot shows lines measured on a node mid-animation.
  await expect
    .poll(() =>
      page.evaluate(() =>
        document.getAnimations().every((animation) => animation.playState === "finished"),
      ),
    )
    .toBe(true);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

// Widening can change the height the page needs, so allow a few passes.
const MAX_VIEWPORT_GROWTH_PASSES = 5;
// A layout that still changes after this many reads fails the test with its last readings.
const MAX_SETTLE_READS = 10;

/** How many viewport pixels the scrolled-away content of the page's scroll containers needs. */
function hiddenOverflow(page: Page) {
  return page.evaluate(() => {
    let width = 0;
    let height = 0;
    for (const element of document.querySelectorAll<HTMLElement>("*")) {
      const style = getComputedStyle(element);
      const scrolls = (overflow: string) => overflow === "auto" || overflow === "scroll";
      // CSS zoom scales the box on screen but not scrollWidth and clientWidth.
      const zoom = element.getBoundingClientRect().width / element.offsetWidth || 1;
      if (scrolls(style.overflowX)) {
        width = Math.max(width, (element.scrollWidth - element.clientWidth) * zoom);
      }
      if (scrolls(style.overflowY)) {
        height = Math.max(height, (element.scrollHeight - element.clientHeight) * zoom);
      }
    }
    return { width: Math.ceil(width), height: Math.ceil(height) };
  });
}

/**
 * hiddenOverflow once the layout has settled. The graph redraws its connectors in an
 * animation frame after a resize, and the redraw can change the overflow again.
 */
async function settledHiddenOverflow(page: Page) {
  let previous = await hiddenOverflow(page);
  for (let read = 1; read < MAX_SETTLE_READS; read++) {
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    const current = await hiddenOverflow(page);
    if (current.width === previous.width && current.height === previous.height) return current;
    previous = current;
  }
  throw new Error(`Layout did not settle; last overflow ${JSON.stringify(previous)}`);
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} colour scheme`, () => {
    test.use({ colorScheme });

    test.beforeEach(async ({ page }) => {
      await page.goto("/", { waitUntil: "networkidle" });
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      await expectFontsLoaded(page);
      await expectConnectorsSettled(page);
    });

    test("matches the baseline screenshot", async ({ page }) => {
      await expect(page).toHaveScreenshot(`${colorScheme}.png`, { fullPage: true });
    });

    // The app fills the viewport and its panels scroll, so the first screenshot misses
    // what lies below and beside them. Grow the viewport until no scroll container
    // overflows. Content clipped by overflow: hidden is not measured.
    test("matches the baseline screenshot with every panel unscrolled", async ({ page }) => {
      for (let pass = 0; pass < MAX_VIEWPORT_GROWTH_PASSES; pass++) {
        const overflow = await settledHiddenOverflow(page);
        if (overflow.width === 0 && overflow.height === 0) break;
        // Widen first: a wider layout can need less height.
        const viewport = page.viewportSize()!;
        await page.setViewportSize({
          width: viewport.width + overflow.width,
          height: viewport.height + (overflow.width === 0 ? overflow.height : 0),
        });
      }
      expect(await settledHiddenOverflow(page)).toEqual({ width: 0, height: 0 });
      await expect(page).toHaveScreenshot(`${colorScheme}-all.png`, { fullPage: true });
    });

    // One overlay, to catch styling regressions in modals. The e2e tests cover the
    // other interaction states.
    test("matches the baseline screenshot with a data file open", async ({ page }) => {
      await page.locator(".node--data", { hasText: "d1.parquet" }).click();
      await expect(page.locator(".modal-panel .grid")).toBeVisible();
      // Keep hover styles out of the screenshot.
      await page.mouse.move(0, 0);
      await expectModalOpened(page);
      await expect(page).toHaveScreenshot(`${colorScheme}-modal.png`, { animations: "disabled" });
    });

    // On a phone the panels stack and the page scrolls as one document. The toolbar and
    // the graph scroll sideways in their own boxes; what they hide at first is reached by
    // scrolling them, which the e2e tests in tests/e2e/phone.spec.ts cover.
    test.describe("phone", () => {
      test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

      test("matches the baseline screenshot", async ({ page }) => {
        await expect(page).toHaveScreenshot(`${colorScheme}-phone.png`, { fullPage: true });
      });
    });
  });
}
