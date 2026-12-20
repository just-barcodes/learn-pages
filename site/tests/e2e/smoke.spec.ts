import { expect, test, type Page } from "@playwright/test";

// The site root only forwards to the list of learning topics. Requests to that site get a stub,
// so the test does not depend on it.
const HUB = "https://rupprechter.ch/learnings/";

test.beforeEach(async ({ page }) => {
  await page.route("https://rupprechter.ch/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Learnings</title>" }),
  );
});

async function expectCleanForward(page: Page): Promise<void> {
  const problems: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") problems.push(`console error: ${msg.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`uncaught error: ${error.message}`));
  page.on("response", (response) => {
    if (response.status() >= 400) problems.push(`HTTP ${response.status()}: ${response.url()}`);
  });

  // The root page navigates away while loading, so wait only for its response.
  await page.goto("/", { waitUntil: "commit" });
  await expect(page).toHaveURL(HUB);
  await page.waitForLoadState("networkidle");
  expect(problems).toEqual([]);
}

test("/ forwards when scripts run", async ({ page }) => {
  await expectCleanForward(page);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("/ forwards with the meta refresh", async ({ page }) => {
    await expectCleanForward(page);
  });
});
