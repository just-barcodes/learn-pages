import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { RESOURCES } from "../../src/csp/sample";
import { SECTIONS } from "../../src/sections";

const CONFIG_HASH = `sha256-${RESOURCES.find((r) => r.id === "config")!.sha256}`;

const row = (page: Page, id: string) => page.locator(`[data-resource="${id}"]`);
const verdict = (page: Page, id: string) => row(page, id).locator(".verdict");
const policyBox = (page: Page) => page.getByRole("textbox", { name: "Policy" });
const matcherVerdict = (page: Page) => page.locator(".matcher__verdict");
const openDetails = async (page: Page, id: string) => {
  const details = row(page, id).locator("details");
  await details.locator("summary").click();
  return details;
};

test("the page renders the sections in contents order", async ({ page }) => {
  await page.goto("/");
  const ids = await page.locator("section.section").evaluateAll((els) => els.map((el) => el.id));
  expect(ids).toEqual(SECTIONS.map((s) => s.id));
});

for (const { id, title } of SECTIONS) {
  test(`the contents link to ${id} jumps to its heading and updates the hash`, async ({ page }) => {
    await page.goto("/");
    await page
      .getByRole("navigation", { name: "Contents" })
      .getByRole("link", { name: title, exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    await expect(
      page.getByRole("heading", { level: 2, name: title, exact: true }),
    ).toBeInViewport();
  });
}

test("the playground opens on the strict preset and labels each row", async ({ page }) => {
  await page.goto("/#playground");
  await expect(page.getByRole("button", { name: "Strict (nonce)", pressed: true })).toBeVisible();
  for (const id of ["xss-inline", "xss-cdn", "base", "onclick", "eval"])
    await expect(verdict(page, id)).toHaveText("Blocked");
  for (const id of ["app-js", "config", "htmx", "gtag", "css", "worker"])
    await expect(verdict(page, id)).toHaveText("Allowed");
  await expect(page.getByText("Injected payloads stopped: 3 of 3.")).toBeVisible();
});

test("the allowlist preset lets the injected CDN script through", async ({ page }) => {
  await page.goto("/#playground");
  await page.getByRole("button", { name: "Host allowlist" }).click();
  await expect(verdict(page, "xss-cdn")).toHaveText("Allowed");
  await expect(row(page, "xss-cdn")).toContainText(
    "matches https://cdn.jsdelivr.net in script-src",
  );
  await expect(page.getByText("Legitimate features broken: 3.", { exact: false })).toBeVisible();
});

test("the 'unsafe-inline' preset lets injected inline script run", async ({ page }) => {
  await page.goto("/#playground");
  await page.getByRole("button", { name: "Allowlist + 'unsafe-inline'" }).click();
  await expect(verdict(page, "xss-inline")).toHaveText("Allowed");
  await expect(page.getByText("Injected payloads stopped: 0 of 3.")).toBeVisible();
});

test("editing the policy re-evaluates and explains mistakes", async ({ page }) => {
  await page.goto("/#playground");
  await policyBox(page).fill("default-src self");
  await expect(
    page.getByText("self without quotes is a host name, not a keyword. Write 'self'."),
  ).toBeVisible();
  await expect(verdict(page, "css")).toHaveText("Blocked");

  await policyBox(page).fill("default-src 'self'");
  await expect(verdict(page, "css")).toHaveText("Allowed");
  await expect(verdict(page, "img-cdn")).toHaveText("Blocked");
  await expect(row(page, "img-cdn")).toContainText("default-src (fallback for img-src)");
});

test("report-only reports instead of blocking, with the report body", async ({ page }) => {
  await page.goto("/#playground");
  await page.getByRole("radio", { name: /Content-Security-Policy-Report-Only/ }).check();
  await expect(verdict(page, "xss-inline")).toHaveText("Reported");
  await expect(page.getByText("Report-only: every injected payload still runs.")).toBeVisible();

  const details = await openDetails(page, "xss-inline");
  await expect(details).toContainText("POST to the endpoint named csp");
  await expect(details).toContainText('"type": "csp-violation"');
  await expect(details).toContainText('"disposition": "report"');
});

test("a violation without a reporting directive sends no report", async ({ page }) => {
  await page.goto("/#playground");
  await policyBox(page).fill("script-src 'none'");
  const details = await openDetails(page, "app-js");
  await expect(details).toContainText(
    "No report is sent: the policy has neither report-to nor report-uri.",
  );
});

test("a row shows its fallback list", async ({ page }) => {
  await page.goto("/#playground");
  await policyBox(page).fill("script-src 'none'");
  const details = await openDetails(page, "app-js");
  await expect(details).toContainText("script-src-elem not set");
  await expect(details).toContainText("script-src decides");
  await expect(details).toContainText("default-src not consulted");
});

for (const [policy, announced] of [
  ["default-src self", "1 note on this policy."],
  ["default-src self; img-src self", "2 notes on this policy."],
]) {
  test(`the number of policy notes is announced: ${policy}`, async ({ page }) => {
    await page.goto("/#playground");
    await policyBox(page).fill(policy);
    await expect(page.getByTestId("notes-count")).toHaveText(announced);
  });
}

for (const [policy, reason] of [
  ["script-src 'none'; report-to", "report-to names no endpoint, and it replaces report-uri"],
  ["script-src 'none'; report-uri https://", "report-uri lists no valid URL"],
]) {
  test(`a reporting directive without a usable endpoint sends no report: ${policy}`, async ({
    page,
  }) => {
    await page.goto("/#playground");
    await policyBox(page).fill(policy);
    const details = await openDetails(page, "app-js");
    await expect(details).toContainText(`No report is sent: ${reason}.`);
  });
}

test("the note count clears when the notes go away", async ({ page }) => {
  await page.goto("/#playground");
  await policyBox(page).fill("default-src self");
  await expect(page.getByTestId("notes-count")).toHaveText("1 note on this policy.");
  await policyBox(page).fill("default-src 'self'");
  await expect(page.getByTestId("notes-count")).toHaveText("");
});

test("the whole results summary is one live region", async ({ page }) => {
  await page.goto("/#playground");
  const summary = page.locator(".pg__summary");
  await expect(summary).toHaveAttribute("aria-live", "polite");
  await expect(summary).toContainText("blocked.");
  await expect(summary).toContainText("Injected payloads stopped");
});

test("report-uri with several URLs sends one POST to each", async ({ page }) => {
  await page.goto("/#playground");
  await policyBox(page).fill("script-src 'none'; report-uri /a https:// https://r.example/b");
  const details = await openDetails(page, "app-js");
  await expect(details).toContainText(
    "One POST to each of https://shop.example/a, https://r.example/b,",
  );
});

test("report-uri sends a legacy csp-report", async ({ page }) => {
  await page.goto("/#playground");
  await policyBox(page).fill("script-src 'none'; report-uri /csp");
  const details = await openDetails(page, "app-js");
  await expect(details).toContainText("POST to https://shop.example/csp");
  await expect(details).toContainText('"csp-report"');
});

test("a <meta> policy sends no report to report-uri, and the row says why", async ({ page }) => {
  await page.goto("/#playground");
  await page.getByRole("radio", { name: /meta http-equiv/ }).check();
  await policyBox(page).fill("script-src 'none'; report-uri /csp");
  const details = await openDetails(page, "app-js");
  await expect(details).toContainText("No report is sent: a <meta> policy ignores report-uri.");
});

test("a preset is chosen from the keyboard", async ({ page }) => {
  await page.goto("/#playground");
  await page.getByRole("button", { name: "Host allowlist" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Host allowlist", pressed: true })).toBeVisible();
});

test("the delivery radios work with arrow keys", async ({ page }) => {
  await page.goto("/#playground");
  await page.getByRole("radio", { name: /Content-Security-Policy header, enforced/ }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("radio", { name: /Report-Only/ })).toBeChecked();
});

test("a row's details open from the keyboard", async ({ page }) => {
  await page.goto("/#playground");
  await row(page, "xss-inline").locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(row(page, "xss-inline").locator("details")).toHaveAttribute("open", "");
});

test("a pasted hash allows the inline script it was computed from", async ({ page }) => {
  await page.goto("/#playground");
  await policyBox(page).fill(`script-src '${CONFIG_HASH}'`);
  await expect(verdict(page, "config")).toHaveText("Allowed");
  const details = await openDetails(page, "config");
  await expect(details).toContainText(`'${CONFIG_HASH}'`);
  await expect(verdict(page, "xss-inline")).toHaveText("Blocked");
});

test("a <meta> policy ignores frame-ancestors", async ({ page }) => {
  await page.goto("/#playground");
  await page.getByRole("radio", { name: /meta http-equiv/ }).check();
  await policyBox(page).fill("frame-ancestors 'none'; script-src 'self'");
  await expect(
    page.getByText("frame-ancestors is ignored in a <meta> policy.", { exact: false }),
  ).toBeVisible();
});

test("the source matcher explains a match and a mismatch", async ({ page }) => {
  await page.goto("/#syntax");
  await page.getByRole("button", { name: "*.shop.example → https://shop.example/app.js" }).click();
  await expect(matcherVerdict(page)).toHaveText("Does not match");
  await expect(
    page.getByText("A *. wildcard does not match the bare domain.", { exact: false }),
  ).toBeVisible();

  await page.getByRole("textbox", { name: "Source expression" }).fill("'self'");
  await expect(matcherVerdict(page)).toHaveText("Matches");
  await expect(page.getByText("'self' matches the page's own origin.")).toBeVisible();
});

test.describe("the source matcher says what is missing", () => {
  const field = (page: Page, name: string | RegExp) => page.getByRole("textbox", { name });

  test.beforeEach(async ({ page }) => {
    await page.goto("/#syntax");
  });

  test("an invalid requested URL", async ({ page }) => {
    const url = field(page, "Requested URL");
    await url.fill("not a url");
    await expect(matcherVerdict(page)).toHaveText("Enter an absolute requested URL.");
    await expect(url).toHaveAttribute("aria-invalid", "true");
    await expect(url).toHaveAccessibleDescription("Enter an absolute requested URL.");
  });

  test("an empty source expression", async ({ page }) => {
    const expression = field(page, "Source expression");
    await expression.fill(" ");
    await expect(matcherVerdict(page)).toHaveText("Enter a source expression.");
    await expect(expression).toHaveAccessibleDescription("Enter a source expression.");
    await expect(field(page, "Requested URL")).not.toHaveAttribute("aria-invalid", "true");
  });

  test("two invalid fields at once", async ({ page }) => {
    await field(page, "Source expression").fill(" ");
    await field(page, "Requested URL").fill("not a url");
    await expect(matcherVerdict(page)).toHaveText([
      "Enter a source expression.",
      "Enter an absolute requested URL.",
    ]);
  });

  test("an invalid page URL", async ({ page }) => {
    const pageUrl = field(page, /Page URL/);
    await pageUrl.fill("shop.example");
    await expect(matcherVerdict(page)).toHaveText("Enter an absolute page URL.");
    await expect(pageUrl).toHaveAccessibleDescription("Enter an absolute page URL.");
  });
});

test("the source matcher keeps a no-break space, as a policy would", async ({ page }) => {
  await page.goto("/#syntax");
  await page.getByRole("textbox", { name: "Source expression" }).fill("'self'\u00a0");
  await expect(matcherVerdict(page)).toHaveText("Does not match");
  await expect(
    page.getByText("in a policy, the whole directive is dropped", { exact: false }),
  ).toBeVisible();
});

test("the page requests nothing from other origins", async ({ page, baseURL }) => {
  const origins = new Set<string>();
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol === "http:" || url.protocol === "https:") origins.add(url.origin);
  });
  await page.goto("/", { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  expect([...origins]).toEqual([new URL(baseURL!).origin]);
});

test("the theme follows the system while not toggled", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const html = page.locator("html");
  await expect(html).not.toHaveAttribute("data-theme");

  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.getByRole("button", { name: "Light theme" })).toBeVisible();
  await expect(html).not.toHaveAttribute("data-theme");
});

test("a toggled theme persists across reloads", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const html = page.locator("html");
  await page.getByRole("button", { name: "Dark theme" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Light theme" })).toBeVisible();
});

const ELLIPSIS = "\u2026";

test("the console message quoted in the introduction matches what Chromium prints", async ({
  page,
}) => {
  await page.goto("/");
  const [start, rest] = (await page.getByTestId("console-quote").innerText())
    .split(ELLIPSIS)
    .map((part) => part.trim());
  expect(start).toBeTruthy();
  expect(rest).toBeTruthy();

  await page.route("https://shop.example/", (route) =>
    route.fulfill({
      contentType: "text/html",
      headers: { "content-security-policy": "script-src 'self'" },
      body: `<script src="https://evil.example/x.js"></script>`,
    }),
  );
  const [blockedScriptMessage] = await Promise.all([
    page.waitForEvent("console", (msg) => msg.text().startsWith(start)),
    page.goto("https://shop.example/"),
  ]);
  expect(blockedScriptMessage.type()).toBe("error");
  expect(blockedScriptMessage.text()).toContain(rest);
});

// The page quotes the browser's own messages. Producing them here catches drift after a
// Chromium update. Routed pages are fulfilled locally, so nothing leaves the machine.
const QUOTED_MESSAGES = [
  {
    name: "inline script",
    start: "Executing inline script violates",
    policy: "script-src 'self'",
    body: `<script>window.__CONFIG__ = { currency: "EUR" };</script>`,
  },
  {
    name: "Trusted Types",
    start: "Failed to set the 'innerHTML' property",
    policy: "require-trusted-types-for 'script'",
    body: `<div id="d"></div><script>document.getElementById("d").innerHTML = "<b>x</b>";</script>`,
  },
];

for (const { name, start, policy, body } of QUOTED_MESSAGES)
  test(`the quoted ${name} message matches what Chromium prints`, async ({ page }) => {
    await page.goto("/#script-src");
    const quote = (await page.locator("pre").filter({ hasText: start }).innerText())
      .replace(/\s+/g, " ")
      .trim();

    const messages: string[] = [];
    page.on("console", (msg) => messages.push(msg.text()));
    page.on("pageerror", (error) => messages.push(`Uncaught ${error.name}: ${error.message}`));
    await page.route("https://shop.example/", (route) =>
      route.fulfill({
        contentType: "text/html",
        headers: { "content-security-policy": policy },
        body,
      }),
    );
    await page.goto("https://shop.example/");
    await expect.poll(() => messages).toContain(quote);
  });
