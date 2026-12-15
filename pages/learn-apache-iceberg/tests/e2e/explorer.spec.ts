import { expect, test, type Page } from "@playwright/test";
import pageMeta from "../../page.json" with { type: "json" };

/** Read the numeric value of a stat card by its label. */
async function stat(page: Page, label: string): Promise<number> {
  const card = page.locator(".stat", { hasText: label });
  return Number(await card.locator(".stat__value").innerText());
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".header__title")).toHaveText("Inside an Apache Iceberg Table");
});

test("append commits a snapshot and grows the live-row count", async ({ page }) => {
  expect(await stat(page, "live rows")).toBe(6);
  await page.locator(".append__main").click();
  await expect(page.locator(".view-badge__value")).toHaveText("s2");
  expect(await stat(page, "live rows")).toBe(12);
  expect(await stat(page, "snapshots")).toBe(2);
});

test("time travel views an old snapshot and jumps back to current", async ({ page }) => {
  await page.locator(".append__main").click();
  await expect(page.locator(".view-badge__value")).toHaveText("s2");

  await page.locator(".node--snapshot", { hasText: "s1" }).click();
  await expect(page.locator(".view-badge__label")).toHaveText("TIME TRAVEL");
  await expect(page.locator(".view-badge__value")).toHaveText("s1");

  await page.locator(".view-badge__jump").click();
  await expect(page.locator(".view-badge__value")).toHaveText("s2");
});

test("inspecting a data file opens the grid and Escape closes it", async ({ page }) => {
  await page.locator(".node--data", { hasText: "d1.parquet" }).click();
  const modal = page.locator(".modal-panel");
  await expect(modal).toBeVisible();
  await expect(modal.locator(".modal-head__title")).toHaveText("d1.parquet");
  await expect(modal.locator(".grid")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();
});

test("the inspector is a modal dialog that traps Tab and returns focus", async ({ page }) => {
  const opener = page.locator(".node--manifest", { hasText: "m1.avro" });
  await opener.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "m1.avro" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute("aria-modal", "true");
  await expect(dialog).toBeFocused();

  // Close is the first Tab stop and the last spec link the last one; Tab wraps between them.
  const close = dialog.getByRole("button", { name: "Close" });
  const lastNoteLink = dialog.locator(".inspector-notes a").last();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(lastNoteLink).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test("Tab reaches the links in an overflowing dialog body and scrolls it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 380 });
  await page.locator(".node--data", { hasText: "d1.parquet" }).first().focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "d1.parquet" });
  const body = dialog.locator(".modal-body");
  const close = dialog.getByRole("button", { name: "Close" });
  await expect(dialog).toBeFocused();
  expect(await body.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  // The body holds the spec links, so Modal does not make it a Tab stop of its own (that
  // fallback is only for a scroller with nothing focusable inside). Focusing a link inside
  // it scrolls it into view, and ArrowUp then scrolls it back toward the top.
  await page.keyboard.press("Shift+Tab");
  const lastNoteLink = body.locator(".inspector-notes a").last();
  await expect(lastNoteLink).toBeFocused();
  await expect(lastNoteLink).toBeInViewport();
  const scrollTopAfterFocus = await body.evaluate((el) => el.scrollTop);
  expect(scrollTopAfterFocus).toBeGreaterThan(0);
  await page.keyboard.press("ArrowUp");
  await expect.poll(() => body.evaluate((el) => el.scrollTop)).toBeLessThan(scrollTopAfterFocus);
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
});

test("the row picker is a labelled modal dialog and returns focus", async ({ page }) => {
  const opener = page.locator(".action", { hasText: "Delete rows" });
  await opener.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Delete rows" });
  await expect(dialog).toHaveAttribute("aria-modal", "true");
  await expect(dialog).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test("a jump link moves focus to the dialog with the new content", async ({ page }) => {
  await page.locator(".node--manifest", { hasText: "m1.avro" }).click();
  await page.getByRole("dialog").locator(".jump-link.node--data").first().click();
  const dialog = page.getByRole("dialog", { name: /\.parquet$/ });
  await expect(dialog).toBeVisible();
  await expect(dialog).toBeFocused();
});

test("merge-on-read delete writes a delete file", async ({ page }) => {
  await page.locator(".action", { hasText: "Delete rows" }).click();
  const picker = page.locator(".picker__rows");
  await expect(picker).toBeVisible();
  await picker.locator(".picker__row").first().click();
  await page.locator(".picker__confirm.is-enabled").click();
  expect(await stat(page, "delete files")).toBe(1);
  expect(await stat(page, "live rows")).toBe(5);
});

test("a manifest popout shows at-a-glance facts, jump links, and entries", async ({ page }) => {
  await page.locator(".node--manifest", { hasText: "m1.avro" }).click();
  const modal = page.locator(".modal-panel");
  await expect(modal.locator(".modal-head__title")).toHaveText("m1.avro");
  await expect(modal.locator(".inspector-section").first()).toHaveText("At a glance");
  await expect(modal.locator(".fact", { hasText: "content" })).toContainText("DATA");
  await expect(modal.locator(".fact", { hasText: "spec" })).toContainText("month(order_date)");
  // At medium, per-column min/max stats are hidden.
  await expect(modal.locator(".entry__stats")).toHaveCount(0);
  // Jump link navigates to a referenced data file.
  await modal.locator(".jump-link.node--data").first().click();
  await expect(modal.locator(".grid")).toBeVisible();
  await expect(modal.locator(".modal-head__title")).toContainText(".parquet");
});

test("column min/max stats appear in manifest details only at the advanced level", async ({
  page,
}) => {
  const modal = page.locator(".modal-panel");
  // Medium (default): stats hidden.
  await page.locator(".node--manifest", { hasText: "m1.avro" }).click();
  await expect(modal.locator(".entry__stats")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();

  // Advanced: stats shown.
  await page.locator(".segmented__btn", { hasText: "Advanced" }).click();
  await page.locator(".node--manifest", { hasText: "m1.avro" }).click();
  await expect(modal.locator(".entry__stats").first()).toContainText("order_id min 1001 max 1003");
});

test("simple mode hides the metadata + manifest layers and trims the panel", async ({ page }) => {
  const columns = page.locator(".graph-col__head");
  // Default (medium): all five columns.
  await expect(columns).toHaveCount(5);

  await page.locator(".segmented__btn", { hasText: "Simple" }).click();
  await expect(columns).toHaveCount(3);
  await expect(columns.nth(0)).toContainText("Catalog");
  await expect(columns.nth(1)).toContainText("Snapshots");
  await expect(columns.nth(2)).toContainText("Data & delete files");
  // Panel trims: fewer stat cards and no metadata/manifest legend entries.
  await expect(page.locator(".stat")).toHaveCount(4);
  await expect(page.locator(".legend__text", { hasText: "Metadata" })).toHaveCount(0);
  await expect(page.locator(".legend__text", { hasText: "Manifest" })).toHaveCount(0);
});

test("the query planner prunes files whose stats cannot match", async ({ page }) => {
  await page.locator(".segmented__btn", { hasText: "Advanced" }).click();
  await page.locator(".query__select").first().selectOption("order_id");
  await page.locator(".query__select").nth(1).selectOption(">");
  await page.locator(".query__input").fill("1003");
  await page.locator(".query__run").click();
  await expect(page.locator(".query__result")).toContainText("1/2 scanned");
  await expect(page.locator(".query__result")).toContainText("1 pruned");
});

test("schema evolution adds a column that old files read back as null", async ({ page }) => {
  await page.locator(".segmented__btn", { hasText: "Advanced" }).click();
  expect(await stat(page, "schema versions")).toBe(1);

  // Evolve the schema: adds the `region` column (metadata-only, no new snapshot).
  await page.locator(".action", { hasText: "Evolve schema" }).click();
  expect(await stat(page, "schema versions")).toBe(2);
  await expect(page.locator(".view-badge__value")).toHaveText("s1"); // pointer unchanged

  // d1 was written under the old schema, so region backfills as null via field id.
  await page.locator(".node--data", { hasText: "d1.parquet" }).click();
  const modal = page.locator(".modal-panel");
  await expect(modal.locator(".modal-head__title")).toHaveText("d1.parquet");
  await expect(modal.locator(".grid__th", { hasText: "region" })).toBeVisible();
  await expect(modal.locator(".grid tbody tr").first().locator("td").last()).toHaveText("null");
});

test("the delete picker follows the current schema", async ({ page }) => {
  await page.locator(".segmented__btn", { hasText: "Advanced" }).click();
  // Evolve twice: add region (schema 1), then rename customer -> customer_name (schema 2).
  const evolve = page.locator(".action", { hasText: "Evolve schema" });
  await evolve.click();
  await evolve.click();

  await page.locator(".action", { hasText: "Delete rows" }).click();
  const header = page.locator(".picker__cols");
  await expect(header).toContainText("customer_name");
  await expect(header).not.toContainText(/\bcustomer\b/); // renamed away from the old label
  await expect(header).toContainText("region");
  // Rows come from files written under schema 0, so region backfills as null.
  await expect(page.locator(".picker__row").first()).toContainText("null");
});

test("the theme toggle flips light and dark", async ({ page }) => {
  const html = page.locator("html");
  await page.locator(".theme-toggle").click();
  const first = await html.getAttribute("data-theme");
  await page.locator(".theme-toggle").click();
  const second = await html.getAttribute("data-theme");
  expect(first).not.toBe(second);
  expect(new Set([first, second])).toEqual(new Set(["dark", "light"]));
});

test("the header states the audience from page.json and the spec version", async ({ page }) => {
  const audience = page.locator(".header__audience");
  const version = page.locator(".header__version");
  await expect(audience).toHaveText("For: " + pageMeta.audience);
  await expect(version).toHaveText("Models format version 2 of the Iceberg table spec.");
  await expect(version.getByRole("link", { name: "Iceberg table spec" })).toHaveAttribute(
    "href",
    "https://iceberg.apache.org/spec/#format-versioning",
  );
});

test("the scope card links what the page leaves out", async ({ page }) => {
  const scope = page.locator(".scope");
  for (const [name, href] of [
    ["REST catalog", "https://iceberg.apache.org/rest-catalog-spec/"],
    ["Equality delete files", "https://iceberg.apache.org/spec/#equality-delete-files"],
    ["deletion vectors", "https://iceberg.apache.org/spec/#deletion-vectors"],
    ["row lineage", "https://iceberg.apache.org/spec/#row-lineage"],
    ["multi-engine support", "https://iceberg.apache.org/multi-engine-support/"],
  ]) {
    await expect(scope.getByRole("link", { name })).toHaveAttribute("href", href);
  }
  await expect(scope).toContainText("Models format version 2");
  await expect(scope).toContainText("(which replace position delete files)");
});

test("the inspector links the spec and marks simplifications", async ({ page }) => {
  await page.locator(".node--manifest", { hasText: "m1.avro" }).click();
  const notes = page.locator(".modal-panel .inspector-notes");
  await expect(notes.getByRole("link", { name: "Manifests" })).toHaveAttribute(
    "href",
    "https://iceberg.apache.org/spec/#manifests",
  );
  await expect(notes).toContainText("Simplified: Decoded from Avro");
  await expect(notes).toContainText("Iceberg's default target for a data file is 512 MB.");
});

test("the result card puts aria-live on its title and body, not on the card or bullets", async ({
  page,
}) => {
  const card = page.locator(".whathappened");
  await expect(card).not.toHaveAttribute("aria-live");
  await expect(card.locator(".whathappened__title")).toHaveAttribute("aria-live", "polite");
  await expect(card.locator(".whathappened__body")).toHaveAttribute("aria-live", "polite");
  await page.locator(".append__main").click();
  await expect(card.locator(".whathappened__bullets")).toBeVisible();
  await expect(card.locator(".whathappened__bullets")).not.toHaveAttribute("aria-live");
});
