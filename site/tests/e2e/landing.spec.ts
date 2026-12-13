import { expect, test } from "@playwright/test";
import { readPages } from "../../src/metadata.ts";
import { pagesDir } from "../../src/paths.ts";

// The landing page's main interaction: a link to every page, at its relative folder.
test("links to every page under its folder name", async ({ page }) => {
  const pageMetas = readPages(pagesDir);
  expect(pageMetas.length).toBeGreaterThan(0);

  await page.goto("/");
  for (const meta of pageMetas) {
    await expect(page.getByRole("link", { name: meta.title, exact: true })).toHaveAttribute(
      "href",
      `./${meta.slug}/`,
    );
  }
});
