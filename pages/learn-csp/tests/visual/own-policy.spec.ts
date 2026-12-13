import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

// Runs in the visual project because that one serves the production build, which carries
// the page's own policy. The dev server has none: Vite injects inline scripts there.

/**
 * Collects violations in the page, where every CSP and Trusted Types violation fires a
 * securitypolicyviolation event. Call before page.goto.
 */
async function collectViolations(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const violations: string[] = [];
    Object.assign(window, { violations });
    document.addEventListener("securitypolicyviolation", (e) =>
      violations.push(`${e.effectiveDirective} ${e.blockedURI}`),
    );
  });
}

/**
 * The violations collected so far. CSP3 § 5.5 queues a task for each event, so read with
 * expect.poll. The spec names no task source for it; Chromium delivers them in the order
 * they were queued.
 */
async function readViolations(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { violations: string[] }).violations);
}

/** The violation a string assigned to innerHTML causes under the page's policy. */
const PLANTED_VIOLATION = "require-trusted-types-for trusted-types-sink";

test("the built page raises no violation of its own policy before a planted one", async ({
  page,
}) => {
  await collectViolations(page);
  await page.goto("/", { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  // Every interaction that renders new content, so a Trusted Types or inline-style
  // violation at run time would show up too.
  await page.locator("#playground details summary").first().click();
  for (const name of ["Host allowlist", "No policy", "Strict + default-src 'none'"])
    await page.locator("#playground").getByRole("button", { name }).click();
  const sequence = page.getByRole("figure", { name: "One injected script, step by step" });
  await sequence.getByRole("button", { name: "Nonce policy", exact: true }).click();
  await sequence.getByRole("button", { name: "Next →" }).click();
  await sequence.getByRole("button", { name: /^6\. / }).click();
  await page.getByRole("textbox", { name: "Policy" }).fill("default-src 'self'; report-to csp");
  await page.getByRole("radio", { name: /Report-Only/ }).check();
  await page.getByRole("textbox", { name: "Source expression" }).fill("https:");
  await page.getByRole("button", { name: /theme$/ }).click();

  const policy = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute("content");
  expect(policy).toContain("require-trusted-types-for 'script'");
  await expect(page.getByTestId("own-policy")).toContainText("default-src 'none'");
  // A known violation last. In Chromium, once it arrives, any violation queued before it has
  // arrived too; CSP3 does not guarantee that order, so this bounds the wait in practice only.
  await page.evaluate(() => {
    try {
      document.body.innerHTML = "x";
    } catch {
      // Expected: Trusted Types rejects the string.
    }
  });
  await expect.poll(() => readViolations(page)).toEqual([PLANTED_VIOLATION]);
});

// The page says a DevTools innerHTML assignment fails under its policy. This checks that,
// and that the collector above sees a real violation.
test("the built page rejects a plain string assigned to innerHTML", async ({ page }) => {
  await collectViolations(page);
  await page.goto("/");
  await expect(
    page.evaluate(() => {
      document.body.innerHTML = "x";
    }),
  ).rejects.toThrow(/TrustedHTML/);
  await expect.poll(() => readViolations(page)).toEqual([PLANTED_VIOLATION]);
});
