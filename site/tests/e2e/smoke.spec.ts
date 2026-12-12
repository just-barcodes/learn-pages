// matchMedia runs in the page. This workspace is otherwise Node-only, so add the DOM types here.
/// <reference lib="dom" />
import { expect, test } from "@playwright/test";

// Browser smoke test. A new page can copy this file and change HEADING.
const HEADING = "Learning pages";

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} colour scheme`, () => {
    test.use({ colorScheme });

    test("loads cleanly and shows its main heading", async ({ page }) => {
      const problems: string[] = [];
      page.on("console", (msg) => {
        if (msg.type() === "error") problems.push(`console error: ${msg.text()}`);
      });
      page.on("pageerror", (error) => problems.push(`uncaught error: ${error.message}`));
      page.on("requestfailed", (request) =>
        problems.push(`request failed: ${request.url()} (${request.failure()?.errorText})`),
      );
      page.on("response", (response) => {
        if (response.status() >= 400) problems.push(`HTTP ${response.status()}: ${response.url()}`);
      });

      await page.goto("/", { waitUntil: "networkidle" });
      const prefersDark = await page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches);
      expect(prefersDark).toBe(colorScheme === "dark");
      await expect(page.getByRole("heading", { level: 1, name: HEADING })).toBeVisible();
      expect(problems).toEqual([]);
    });
  });
}
