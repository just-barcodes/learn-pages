import { expect, test, type Page } from "@playwright/test";

// The Pitfalls dialog: opened from the header, linkable as #pitfalls, usable by keyboard,
// and its demo buttons run the explorer into the pitfall they describe.

const HEADING = "Inside an Apache Iceberg Table";
const PITFALL_COUNT = 5;

async function openPage(page: Page, hash = "") {
  await page.goto("/" + hash);
  await expect(page.getByRole("heading", { level: 1, name: HEADING })).toBeVisible();
}

function pitfallsDialog(page: Page) {
  return page.getByRole("dialog", { name: "Pitfalls" });
}

function statValue(page: Page, label: string) {
  return page.locator(".stat", { hasText: label }).locator(".stat__value");
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} colour scheme`, () => {
    test.use({ colorScheme });

    test("the header opens the pitfalls and Escape closes them", async ({ page }) => {
      await openPage(page);
      const opener = page.getByRole("button", { name: "Pitfalls" });
      await opener.click();
      const dialog = pitfallsDialog(page);
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("heading", { level: 2 })).toHaveCount(PITFALL_COUNT);
      await expect(page).toHaveURL(/#pitfalls$/);

      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(opener).toBeFocused();
      await expect(page).not.toHaveURL(/#pitfalls/);
    });

    test("the pitfalls work by keyboard alone", async ({ page }) => {
      await openPage(page);
      await page.getByRole("button", { name: "Pitfalls" }).focus();
      await page.keyboard.press("Enter");
      const dialog = pitfallsDialog(page);
      await expect(dialog).toBeFocused();

      await page.keyboard.press("Tab");
      await expect(dialog.getByRole("button", { name: "Close" })).toBeFocused();

      // The first pitfall's source links come next, then its demo.
      const links = dialog.locator("section").first().locator("a");
      const linkCount = await links.count();
      for (let i = 0; i < linkCount; i++) {
        await page.keyboard.press("Tab");
        await expect(links.nth(i)).toBeFocused();
      }
      await page.keyboard.press("Tab");
      const demo = dialog.getByRole("button", { name: /Append twice, then compact/ });
      await expect(demo).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(dialog).toBeHidden();
      await expect(page.locator(".whathappened__title")).toHaveText(/^Compaction → snapshot/);
    });
  });
}

test("a link to #pitfalls opens the dialog, and closing it focuses the header button", async ({
  page,
}) => {
  await openPage(page, "#pitfalls");
  await expect(pitfallsDialog(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Pitfalls" })).toBeFocused();
});

test("changing the hash in the page opens and closes the dialog", async ({ page }) => {
  await openPage(page);
  await page.evaluate(() => {
    window.location.hash = "pitfalls";
  });
  await expect(pitfallsDialog(page)).toBeVisible();
  await page.evaluate(() => {
    window.location.hash = "";
  });
  await expect(pitfallsDialog(page)).toBeHidden();
});

const OTHER_DIALOGS = [
  {
    name: "Delete rows",
    open: (page: Page) => page.getByRole("button", { name: "Delete rows" }).click(),
  },
  {
    name: "m1.avro",
    open: (page: Page) => page.locator(".node--manifest", { hasText: "m1.avro" }).click(),
  },
];

for (const other of OTHER_DIALOGS) {
  test(`a #pitfalls link is dropped while the ${other.name} dialog is open`, async ({ page }) => {
    await openPage(page);
    const overflowBefore = await page.evaluate(() => document.documentElement.style.overflow);
    await other.open(page);
    await expect(page.getByRole("dialog", { name: other.name })).toBeVisible();
    await page.evaluate(() => {
      window.location.hash = "pitfalls";
    });
    await expect.poll(() => page.evaluate(() => window.location.hash)).toBe("");
    await expect(page.getByRole("dialog")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe(overflowBefore);
  });
}

test.describe("at 1600px wide, where the header button sits outside the centred panel", () => {
  test.use({ viewport: { width: 1600, height: 900 } });

  test("a double-click on the header button leaves the dialog open", async ({ page }) => {
    // The first click opens the dialog, so the second lands on its backdrop.
    await openPage(page);
    await page.getByRole("button", { name: "Pitfalls" }).dblclick();
    await expect(pitfallsDialog(page)).toBeVisible();
    await expect(page).toHaveURL(/#pitfalls$/);
  });

  test("a click on the backdrop closes the dialog", async ({ page }) => {
    await openPage(page);
    await page.getByRole("button", { name: "Pitfalls" }).click();
    await expect(pitfallsDialog(page)).toBeVisible();
    // The top-left corner is backdrop, outside the centred panel.
    await page.mouse.click(5, 5);
    await expect(pitfallsDialog(page)).toBeHidden();
    await expect(page).not.toHaveURL(/#pitfalls/);
  });
});

test("opening and closing the dialog adds no history entry and keeps the query", async ({
  page,
}) => {
  await page.goto("/?x=1");
  await expect(page.getByRole("heading", { level: 1, name: HEADING })).toBeVisible();
  const historyBefore = await page.evaluate(() => history.length);
  await page.getByRole("button", { name: "Pitfalls" }).click();
  await expect(page).toHaveURL(/\?x=1#pitfalls$/);
  await page.keyboard.press("Escape");
  await expect(pitfallsDialog(page)).toBeHidden();
  await expect(page).toHaveURL(/\?x=1$/);
  expect(await page.evaluate(() => history.length)).toBe(historyBefore);
});

test("every source link points at the Iceberg site and opens in a new tab", async ({ page }) => {
  await openPage(page, "#pitfalls");
  const links = pitfallsDialog(page).locator("a");
  expect(await links.count()).toBeGreaterThan(0);
  for (const link of await links.all()) {
    await expect(link).toHaveAttribute("href", /^https:\/\/iceberg\.apache\.org\//);
    await expect(link).toHaveAttribute("target", "_blank");
  }
});

test("the expire demo garbage-collects the compacted files", async ({ page }) => {
  await openPage(page, "#pitfalls");
  await pitfallsDialog(page)
    .getByRole("button", { name: /then expire/ })
    .click();
  await expect(page.locator(".whathappened__title")).toHaveText(/^Expired snapshots/);
  await expect(statValue(page, "snapshots")).toHaveText("1");
  await expect(statValue(page, "data files")).toHaveText("1");
});

test("the delete demo writes a delete file", async ({ page }) => {
  await openPage(page, "#pitfalls");
  const before = Number(await statValue(page, "delete files").textContent());
  await pitfallsDialog(page)
    .getByRole("button", { name: /then delete rows/ })
    .click();
  await expect(pitfallsDialog(page)).toBeHidden();
  await expect(page.locator(".whathappened__title")).toHaveText(/^Merge-on-read delete/);
  await expect(statValue(page, "delete files")).toHaveText(String(before + 1));
});

test("the partition demo raises the level to Advanced to show both specs", async ({ page }) => {
  await openPage(page, "#pitfalls");
  await pitfallsDialog(page)
    .getByRole("button", { name: /evolve the spec, append/ })
    .click();
  await expect(page.getByRole("button", { name: "Advanced", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(statValue(page, "partition specs")).toHaveText("2");
});
