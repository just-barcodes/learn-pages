import { expect, test, type Locator, type Page } from "@playwright/test";
import { PHONE, SHORT_PHONE, TABLET } from "../viewports";

// The page on a phone and a tablet: the panels stack, the page scrolls, the graph and the
// toolbar scroll sideways in their own boxes, and every control works by touch.

const HEADING = "Inside a Delta Lake Table";
// WCAG 2.5.5 target size, which the page applies on touch screens (--touch-target).
const MIN_TARGET = 44;
// Bounding boxes come back in fractional pixels.
const SUBPIXEL = 0.5;
const DEFAULT_APPEND_ROWS = 6;
const TYPED_APPEND_ROWS = 9;
const RANDOM_DELETE_COUNT = 2;
// A desktop width, so the test can cross the 900 px breakpoint.
const DESKTOP = { width: 1280, height: 844 };
const SCROLL_STEP = 300;
// A connector ends this close (SVG px) to the node edge it points at.
const CONNECTOR_TOLERANCE = 1;
// Far enough to scroll from the header to the commit log at the bottom.
const PAGE_HEIGHTS_TO_COMMIT_LOG = 4;
// Inside the dialog backdrop's 12 px padding on a phone, so outside the panel.
const BACKDROP_POINT = { x: 4, y: 4 };
const TOUCH = { hasTouch: true, isMobile: true };

type Level = "Simple" | "Medium" | "Advanced";

async function openPage(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: HEADING })).toBeVisible();
}

async function setLevel(page: Page, level: Level) {
  const button = page.getByRole("button", { name: level, exact: true });
  await button.tap();
  await expect(button).toHaveAttribute("aria-pressed", "true");
}

/** Waits for fonts, every running animation (node pop-in, dialog pop-in) and two frames. */
async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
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

async function expectNoSidewaysPageScroll(page: Page) {
  await settle(page);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, "page is wider than the viewport").toBeLessThanOrEqual(0);
}

async function boxOf(target: Locator, name: string) {
  const box = await target.boundingBox();
  expect(box, `${name} is rendered`).not.toBeNull();
  return box!;
}

async function expectInsideViewport(page: Page, target: Locator, name: string) {
  await settle(page);
  const box = await boxOf(target, name);
  const viewport = page.viewportSize()!;
  expect(box.x, `${name} left edge`).toBeGreaterThanOrEqual(0);
  expect(box.y, `${name} top edge`).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, `${name} right edge`).toBeLessThanOrEqual(viewport.width);
  expect(box.y + box.height, `${name} bottom edge`).toBeLessThanOrEqual(viewport.height);
}

async function expectScrollsInside(target: Locator, axis: "x" | "y", name: string) {
  await expect
    .poll(
      () =>
        target.evaluate(
          (el, a) =>
            a === "x" ? el.scrollWidth > el.clientWidth : el.scrollHeight > el.clientHeight,
          axis,
        ),
      { message: `${name} scrolls inside along ${axis}` },
    )
    .toBe(true);
}

/** Every visible button, field, icon link and checkbox row inside `scope` is at least 44 by 44 px. */
async function expectTouchTargets(page: Page, scope: Locator) {
  await settle(page);
  const sizes = await scope
    .locator('button, input, select, .icon-link, [role="checkbox"]')
    .evaluateAll((els) =>
      els
        .filter((el) => el.getClientRects().length > 0)
        .map((el) => {
          const r = el.getBoundingClientRect();
          const name = el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 30);
          return { name: `${el.tagName.toLowerCase()} ${name}`, w: r.width, h: r.height };
        }),
    );
  expect(sizes, "controls to measure").not.toEqual([]);
  const small = sizes.filter((s) => s.w < MIN_TARGET - SUBPIXEL || s.h < MIN_TARGET - SUBPIXEL);
  expect(small, "controls smaller than 44 by 44 px").toEqual([]);
}

async function scrollGraphToEnd(page: Page) {
  await page.locator(".graph-scroll").evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
}

/** Feedback above the graph, the graph above the other panel cards; returns the graph box. */
async function expectStacked(page: Page) {
  await settle(page);
  const feedbackBox = await boxOf(page.locator(".whathappened"), "feedback");
  const graphBox = await boxOf(page.locator(".graph-scroll"), "graph");
  const statsBox = await boxOf(page.locator(".stat-grid"), "stats");
  expect(graphBox.y, "graph below the feedback").toBeGreaterThanOrEqual(
    feedbackBox.y + feedbackBox.height,
  );
  expect(statsBox.y, "stats below the graph").toBeGreaterThanOrEqual(graphBox.y + graphBox.height);
  return graphBox;
}

async function expectHeaderControlsInside(page: Page) {
  await expectInsideViewport(page, page.locator(".header__level"), "detail level");
  await expectInsideViewport(page, page.getByRole("button", { name: "Pitfalls" }), "Pitfalls");
  await expectInsideViewport(
    page,
    page.getByRole("button", { name: "Reset table" }),
    "Reset table",
  );
  await expectInsideViewport(page, page.locator(".icon-link"), "source link");
  await expectInsideViewport(page, page.locator(".theme-toggle"), "theme toggle");
}

/**
 * Every connector ends on the left edge of a node and inside the SVG, and the SVG
 * spans the whole graph, measured in the SVG's own coordinates.
 */
async function expectConnectorsOnNodes(page: Page) {
  await settle(page);
  const result = await page.locator(".graph-inner").evaluate((inner, tolerance) => {
    const svg = inner.querySelector("svg.graph-lines")!;
    const base = svg.getBoundingClientRect();
    const scale = base.width / svg.clientWidth || 1;
    const lefts = [...inner.querySelectorAll(".node")].map(
      (n) => (n.getBoundingClientRect().left - base.left) / scale,
    );
    const ends = [...svg.querySelectorAll("path")].map((path) => {
      const numbers = path
        .getAttribute("d")!
        .match(/-?[\d.]+/g)!
        .map(Number);
      return numbers[numbers.length - 2];
    });
    const offNode = ends.filter((x) => !lefts.some((left) => Math.abs(left - x) <= tolerance));
    return {
      paths: ends.length,
      offNode,
      svgWidth: svg.clientWidth,
      innerWidth: inner.scrollWidth,
      maxEnd: Math.max(...ends),
    };
  }, CONNECTOR_TOLERANCE);
  expect(result.paths, "connectors drawn").toBeGreaterThan(0);
  expect(result.offNode, "connector ends away from every node").toEqual([]);
  expect(result.svgWidth, "SVG spans the graph").toBeGreaterThanOrEqual(result.innerWidth);
  expect(result.maxEnd, "connector ends inside the SVG").toBeLessThanOrEqual(result.svgWidth);
}

async function openCommitDialog(page: Page) {
  await page.locator(".node--version", { hasText: "v0" }).tap();
  const dialog = page.getByRole("dialog", { name: /0000\.json$/ });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Data files sit in the last graph column, so this scrolls there first on a phone. */
async function openDataFileDialog(page: Page) {
  await scrollGraphToEnd(page);
  await page.locator(".node--data", { hasText: "d1.parquet" }).tap();
  const dialog = page.getByRole("dialog", { name: "d1.parquet" });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function openDeletePicker(page: Page) {
  await page.getByRole("button", { name: /^Delete rows/ }).tap();
  const dialog = page.getByRole("dialog", { name: "Delete rows" });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function openPitfallsDialog(page: Page) {
  await page.getByRole("button", { name: "Pitfalls" }).tap();
  const dialog = page.getByRole("dialog", { name: "Pitfalls" });
  await expect(dialog).toBeVisible();
  return dialog;
}

for (const colorScheme of ["light", "dark"] as const) {
  for (const [name, viewport] of [
    ["phone", PHONE],
    ["short phone", SHORT_PHONE],
  ] as const) {
    test.describe(`${name}, ${colorScheme} colour scheme, every level`, () => {
      test.use({ colorScheme, viewport, ...TOUCH });
      test.beforeEach(({ page }) => openPage(page));

      for (const level of ["Simple", "Medium", "Advanced"] as const) {
        test(`has no sideways page scroll at the ${level} level`, async ({ page }) => {
          await setLevel(page, level);
          await expectNoSidewaysPageScroll(page);
        });
      }
    });
  }

  test.describe(`phone, ${colorScheme} colour scheme`, () => {
    test.use({ colorScheme, viewport: PHONE, ...TOUCH });
    test.beforeEach(({ page }) => openPage(page));

    test("stacks the feedback, the graph and the other panel cards", async ({ page }) => {
      const graphBox = await expectStacked(page);
      expect(graphBox.width, "graph box width").toBeLessThanOrEqual(PHONE.width);
      await expect(page.locator(".whathappened")).toBeInViewport();
    });

    test("scrolls the graph sideways inside its own box", async ({ page }) => {
      const graph = page.locator(".graph-scroll");
      const dataFile = page.locator(".node--data").first();
      await expectScrollsInside(graph, "x", "graph");
      await expect(dataFile).not.toBeInViewport();
      await scrollGraphToEnd(page);
      await expect(dataFile).toBeInViewport();
    });

    test("draws every connector onto its node across the whole graph", async ({ page }) => {
      await setLevel(page, "Advanced");
      await expectConnectorsOnNodes(page);
    });

    test("redraws the connectors when the width crosses into the phone layout", async ({
      page,
    }) => {
      await page.setViewportSize(DESKTOP);
      await expectConnectorsOnNodes(page);
      await page.setViewportSize(PHONE);
      await expectConnectorsOnNodes(page);
    });

    test("keeps the page still behind an open dialog and scrolls again after", async ({ page }) => {
      const readScrollY = () => page.evaluate(() => window.scrollY);
      await page.mouse.wheel(0, SCROLL_STEP);
      await expect.poll(readScrollY).toBeGreaterThan(0);
      const commitDialog = await openCommitDialog(page);
      await settle(page);
      const lockedAt = await readScrollY();
      // Wheel over the backdrop, outside the dialog panel. A script could still scroll an
      // overflow: hidden page, so only user scrolling is checked.
      await page.mouse.move(BACKDROP_POINT.x, BACKDROP_POINT.y);
      await page.mouse.wheel(0, SCROLL_STEP);
      await settle(page);
      expect(await readScrollY(), "page scrolled behind the dialog").toBe(lockedAt);
      await commitDialog.getByRole("button", { name: "Close" }).tap();
      await expect(commitDialog).toBeHidden();
      await page.mouse.wheel(0, SCROLL_STEP);
      await expect.poll(readScrollY).toBeGreaterThan(lockedAt);
    });

    test("shrinks the graph back when a level hides columns", async ({ page }) => {
      const readGraphWidth = () => page.locator(".graph-scroll").evaluate((el) => el.scrollWidth);
      await setLevel(page, "Simple");
      await settle(page);
      const simpleWidth = await readGraphWidth();
      await setLevel(page, "Advanced");
      await settle(page);
      expect(await readGraphWidth(), "Advanced is wider").toBeGreaterThan(simpleWidth);
      await setLevel(page, "Simple");
      await settle(page);
      expect(await readGraphWidth(), "back at Simple").toBe(simpleWidth);
    });

    test("scrolls the page down to the commit log", async ({ page }) => {
      const log = page.locator(".commit-log");
      await expect(log).not.toBeInViewport();
      await page.mouse.wheel(0, PHONE.height * PAGE_HEIGHTS_TO_COMMIT_LOG);
      await expect(log).toBeInViewport();
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    });

    test("fits the header controls in the viewport", async ({ page }) => {
      await expectHeaderControlsInside(page);
    });

    test("links to the page source", async ({ page }) => {
      const source = page.getByRole("link", { name: "View source on GitHub" });
      await expect(source).toHaveAttribute("href", /pages\/learn-delta-lake$/);
    });

    test("switches the theme by touch", async ({ page }) => {
      const readTheme = () => page.evaluate(() => document.documentElement.dataset.theme ?? "");
      const before = await readTheme();
      await page.locator(".theme-toggle").tap();
      await expect.poll(readTheme).not.toBe(before);
    });

    test("gives every page control a touch target of at least 44 px", async ({ page }) => {
      await setLevel(page, "Advanced");
      await expectTouchTargets(page, page.locator(".app"));
    });

    test("uses 16 px text in every field, so iOS does not zoom on focus", async ({ page }) => {
      await setLevel(page, "Advanced");
      for (const field of [
        "Rows to append",
        "Filter column",
        "Comparison operator",
        "Filter value",
      ]) {
        await expect(page.getByLabel(field), field).toHaveCSS("font-size", "16px");
      }
    });

    const actions: { name: string; before: string[]; feedbackTitle: RegExp }[] = [
      { name: "Append", before: [], feedbackTitle: /^Append commit/ },
      // OPTIMIZE needs a partition with several files; VACUUM needs files OPTIMIZE removed.
      { name: "Optimize", before: ["Append"], feedbackTitle: /^OPTIMIZE/ },
      { name: "Vacuum", before: ["Append", "Optimize"], feedbackTitle: /^VACUUM reclaimed/ },
      { name: "Checkpoint", before: [], feedbackTitle: /^Checkpoint at version/ },
      { name: "Evolve schema", before: [], feedbackTitle: /^Schema evolution/ },
    ];
    for (const { name, before, feedbackTitle } of actions) {
      test(`keeps the feedback in view after ${name}`, async ({ page }) => {
        await setLevel(page, "Advanced");
        for (const step of before) {
          await page.getByRole("button", { name: new RegExp(`^${step}`) }).tap();
        }
        await page.getByRole("button", { name: new RegExp(`^${name}`) }).tap();
        const title = page.locator(".whathappened__title");
        await expect(title).toHaveText(feedbackTitle);
        await expect(title).toBeInViewport();
      });
    }

    test("runs and clears a query by touch", async ({ page }) => {
      await setLevel(page, "Advanced");
      await page.getByLabel("Filter value").fill("500");
      await page.getByRole("button", { name: "Run", exact: true }).tap();
      await expect(page.locator(".query__result")).toContainText("scanned");
      await expectTouchTargets(page, page.locator(".query"));
      await page.getByRole("button", { name: "Clear", exact: true }).tap();
      await expect(page.locator(".query__result")).toBeHidden();
    });

    test("changes the append row count with the stepper", async ({ page }) => {
      const count = page.locator(".append__count");
      await expect(count).toHaveText(String(DEFAULT_APPEND_ROWS));
      await page.getByRole("button", { name: "More rows" }).tap();
      await expect(count).toHaveText(String(DEFAULT_APPEND_ROWS + 1));
      await page.getByRole("button", { name: "Fewer rows" }).tap();
      await expect(count).toHaveText(String(DEFAULT_APPEND_ROWS));
    });

    test("changes the append row count by typing", async ({ page }) => {
      await page.getByLabel("Rows to append").tap();
      await page.getByLabel("Rows to append").fill(String(TYPED_APPEND_ROWS));
      await expect(page.locator(".append__count")).toHaveText(String(TYPED_APPEND_ROWS));
    });

    test("time-travels by tapping a version and jumps back", async ({ page }) => {
      const badge = page.locator(".view-badge__value");
      // One append commits version 1 after the initial version 0.
      await page.locator(".append__main").tap();
      await expect(badge).toHaveText("v1");
      await page.locator(".node--version", { hasText: "v0" }).tap();
      await expect(page.locator(".view-badge__label")).toHaveText("TIME TRAVEL");
      await expect(badge).toHaveText("v0");
      await expectTouchTargets(page, page.locator(".view-badge"));
      await page.locator(".view-badge__jump").tap();
      await expect(badge).toHaveText("v1");
    });

    test("resets the table by touch", async ({ page }) => {
      const badge = page.locator(".view-badge__value");
      await page.locator(".append__main").tap();
      await expect(badge).toHaveText("v1");
      await page.getByRole("button", { name: "Reset table" }).tap();
      await expect(badge).toHaveText("v0");
    });

    test("fits a data file dialog in the viewport", async ({ page }) => {
      await openDataFileDialog(page);
      await expectInsideViewport(page, page.locator(".modal-panel"), "dialog");
      await expectTouchTargets(page, page.locator(".modal-panel"));
    });

    test("scrolls a wide data file table sideways inside its dialog", async ({ page }) => {
      const dataFileDialog = await openDataFileDialog(page);
      await expectScrollsInside(dataFileDialog.locator(".grid-wrap"), "x", "row table");
      await expectNoSidewaysPageScroll(page);
    });

    test("closes a dialog by touch", async ({ page }) => {
      const dataFileDialog = await openDataFileDialog(page);
      await dataFileDialog.getByRole("button", { name: "Close" }).tap();
      await expect(dataFileDialog).toBeHidden();
    });

    test("follows a Jump to link inside a dialog by touch", async ({ page }) => {
      const commitDialog = await openCommitDialog(page);
      await commitDialog.locator(".jump-link").first().tap();
      await expect(commitDialog).toBeHidden();
      await expect(page.getByRole("dialog")).toBeVisible();
    });

    test("fits the delete picker in the viewport", async ({ page }) => {
      // Three appends give enough rows that the picker list has to scroll.
      for (let i = 0; i < 3; i++) await page.locator(".append__main").tap();
      await openDeletePicker(page);
      await expectInsideViewport(page, page.locator(".modal-panel"), "dialog");
      await expectScrollsInside(page.locator(".picker__rows"), "y", "row list");
      await expectInsideViewport(page, page.locator(".picker__confirm"), "confirm button");
      await expectTouchTargets(page, page.locator(".modal-panel"));
      await expect(page.getByLabel("Random count")).toHaveCSS("font-size", "16px");
    });

    test("deletes a row with the picker by touch", async ({ page }) => {
      const dialog = await openDeletePicker(page);
      await page.locator(".picker__row").first().tap();
      await dialog.locator(".picker__confirm").tap();
      await expect(dialog).toBeHidden();
      // The page starts in copy-on-write mode.
      await expect(page.locator(".whathappened__title")).toHaveText(/^Copy-on-write DELETE/);
    });

    test("switches the delete mode by touch", async ({ page }) => {
      await setLevel(page, "Advanced");
      const deletionVectors = page.getByRole("button", { name: "deletion vectors" });
      await deletionVectors.tap();
      await expect(deletionVectors).toHaveAttribute("aria-pressed", "true");
    });

    test("selects random rows in the picker by touch", async ({ page }) => {
      await openDeletePicker(page);
      await page.getByLabel("Random count").fill(String(RANDOM_DELETE_COUNT));
      await page.getByRole("button", { name: "Select random" }).tap();
      await expect(page.locator(".picker__count b")).toHaveText(String(RANDOM_DELETE_COUNT));
    });

    test("cancels the picker by touch", async ({ page }) => {
      const dialog = await openDeletePicker(page);
      await dialog.getByRole("button", { name: "Cancel" }).tap();
      await expect(dialog).toBeHidden();
    });

    test("opens the pitfalls by touch and fits them in the viewport", async ({ page }) => {
      const dialog = await openPitfallsDialog(page);
      await expectInsideViewport(page, page.locator(".modal-panel"), "dialog");
      await expectTouchTargets(page, page.locator(".modal-panel"));
      await dialog.getByRole("button", { name: "Close" }).tap();
      await expect(dialog).toBeHidden();
    });
  });

  test.describe(`short phone, ${colorScheme} colour scheme`, () => {
    test.use({ colorScheme, viewport: SHORT_PHONE, ...TOUCH });
    test.beforeEach(({ page }) => openPage(page));

    test("scrolls a long inspector inside the dialog", async ({ page }) => {
      // At Advanced the commit dialog adds the raw JSON, so it is longer than the screen.
      await setLevel(page, "Advanced");
      const commitDialog = await openCommitDialog(page);
      await expectInsideViewport(page, page.locator(".modal-panel"), "dialog");
      const body = commitDialog.locator(".modal-body");
      await expectScrollsInside(body, "y", "dialog body");
      const lastLink = commitDialog.locator(".inspector-notes a").last();
      await expect(lastLink).not.toBeInViewport();
      await body.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
      await expect(lastLink).toBeInViewport();
    });

    test("scrolls the pitfalls inside the dialog to the last demo", async ({ page }) => {
      const dialog = await openPitfallsDialog(page);
      await expectInsideViewport(page, page.locator(".modal-panel"), "dialog");
      const body = dialog.locator(".modal-body");
      await expectScrollsInside(body, "y", "dialog body");
      const lastDemo = dialog.locator(".pitfall__demo button").last();
      await expect(lastDemo).not.toBeInViewport();
      await body.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
      await expect(lastDemo).toBeInViewport();
    });
  });

  test.describe(`narrow desktop window, ${colorScheme} colour scheme`, () => {
    test.use({ colorScheme, viewport: TABLET });
    test.beforeEach(({ page }) => openPage(page));

    // A dialog hides the page scrollbar. With classic scrollbars that would widen the page
    // behind it; the reserved gutter prevents it. Headless Chromium draws overlay scrollbars
    // of zero width, so the shift itself cannot be measured here; check the reservation.
    test("reserves the scrollbar gutter so a dialog does not shift the page", async ({ page }) => {
      await expect(page.locator("html")).toHaveCSS("scrollbar-gutter", "stable");
    });
  });

  test.describe(`tablet, ${colorScheme} colour scheme`, () => {
    test.use({ colorScheme, viewport: TABLET, ...TOUCH });
    test.beforeEach(({ page }) => openPage(page));

    test("has no sideways page scroll at the Advanced level", async ({ page }) => {
      await setLevel(page, "Advanced");
      await expectNoSidewaysPageScroll(page);
    });

    test("stacks the feedback, the graph and the other panel cards", async ({ page }) => {
      await expectStacked(page);
    });

    test("fits the header controls in the viewport", async ({ page }) => {
      await expectHeaderControlsInside(page);
    });

    test("fits a data file dialog in the viewport", async ({ page }) => {
      await openDataFileDialog(page);
      await expectInsideViewport(page, page.locator(".modal-panel"), "dialog");
    });
  });
}
