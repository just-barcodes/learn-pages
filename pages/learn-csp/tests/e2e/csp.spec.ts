import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { SECTIONS } from "../../src/sections";
import { NONCE, PAGE_URL, RESOURCES as SAMPLE } from "../../src/csp/sample";
import {
  ATTACK_POLICIES,
  INJECTED_SCRIPT,
  INJECTED_SCRIPT_TAG,
  OWN_SCRIPT,
  REPORT_PATH,
  stepsFor,
} from "../../src/csp/attack";
import type { AttackPolicy } from "../../src/csp/attack";

const CONFIG_HASH = `sha256-${SAMPLE.find((r) => r.id === "config")!.sha256}`;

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

// The introduction quotes Chromium's message for a blocked script loaded from a URL and for a
// blocked inline script. An elided quote leaves out the middle of the message with an ellipsis.
const INTRO_QUOTES = [
  {
    name: "script loaded from a URL",
    testId: "console-quote",
    elided: true,
    body: `<script src="https://evil.example/x.js"></script>`,
  },
  {
    name: "inline script",
    testId: "console-quote-inline",
    elided: false,
    body: "<script>document.title = 'ran';</script>",
  },
];

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

for (const { name, testId, elided, body } of INTRO_QUOTES)
  test(`the introduction's console message for a blocked ${name} matches what Chromium prints`, async ({
    page,
  }) => {
    await page.goto("/");
    const parts = (await page.getByTestId(testId).innerText())
      .split(ELLIPSIS)
      .map((part) => part.trim());
    expect(parts).toHaveLength(elided ? 2 : 1);
    expect(parts).not.toContain("");
    const quoted = new RegExp(`^${parts.map(escapeRegExp).join(".*")}`);

    const messages: { type: string; text: string }[] = [];
    page.on("console", (msg) => messages.push({ type: msg.type(), text: msg.text() }));
    await page.route("https://shop.example/", (route) =>
      route.fulfill({
        contentType: "text/html",
        headers: { "content-security-policy": "script-src 'self'" },
        body,
      }),
    );
    await page.goto("https://shop.example/");
    await expect
      .poll(() => messages)
      .toContainEqual({ type: "error", text: expect.stringMatching(quoted) });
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
    // The attack sequence in #model quotes the inline script message too; it has its own test below.
    const quote = (
      await page.locator("section:not(#model) pre").filter({ hasText: start }).innerText()
    )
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

const sequence = (page: Page) =>
  page.getByRole("figure", { name: "One injected script, step by step" });
const stepButton = (page: Page, n: number) =>
  sequence(page).getByRole("button", { name: new RegExp(`^${n}\\. `) });
const stepDetail = (page: Page) => sequence(page).locator(".seq__detail");
const choosePolicy = (page: Page, label: string) =>
  sequence(page)
    .getByRole("group", { name: "Policy" })
    .getByRole("button", { name: label, exact: true });
const attackPolicy = (id: AttackPolicy["id"]) => ATTACK_POLICIES.find((p) => p.id === id)!;

// Step positions in the sequence, 1-based as the page numbers them.
const OWN_SCRIPT_STEP = 4;
const INJECTED_SCRIPT_STEP = 5;
const stepCount = (policy: AttackPolicy) => stepsFor(policy).length;

/**
 * The checkout page as the shop serves it in the sequence. The injected script tag starts
 * at column 1 of its sample line, so Chromium's report has the sample's line and column.
 */
function checkoutHtml(policy: AttackPolicy): string {
  const ownScript = `<script${policy.usesNonce ? ` nonce="${NONCE}"` : ""}>${OWN_SCRIPT.content}</script>`;
  const injectedLine = INJECTED_SCRIPT.line!;
  const placed = new Map([
    [1, "<!doctype html>"],
    [OWN_SCRIPT.line!, ownScript],
    [injectedLine - 1, "<p>Great fit!"],
    [injectedLine, INJECTED_SCRIPT_TAG],
    [injectedLine + 1, "</p>"],
  ]);
  return Array.from({ length: injectedLine + 1 }, (_, i) => placed.get(i + 1) ?? "").join("\n");
}

interface ShopTraffic {
  evilRequests: string[];
  reports: { contentType: string | undefined; body: string | null }[];
}

/** Serves the checkout page under a policy. Every request is fulfilled locally. */
async function serveCheckout(page: Page, policy: AttackPolicy): Promise<ShopTraffic> {
  const traffic: ShopTraffic = { evilRequests: [], reports: [] };
  const context = page.context();
  await context.route("https://evil.example/**", (route) => {
    traffic.evilRequests.push(route.request().url());
    return route.fulfill({ status: 204 });
  });
  await context.route(`https://shop.example${REPORT_PATH}`, (route) => {
    traffic.reports.push({
      contentType: route.request().headers()["content-type"],
      body: route.request().postData(),
    });
    return route.fulfill({ status: 204 });
  });
  await context.route(PAGE_URL, (route) =>
    route.fulfill({
      contentType: "text/html",
      headers: policy.header ? { "content-security-policy": policy.header } : {},
      body: checkoutHtml(policy),
    }),
  );
  return traffic;
}

/** What the sequence shows for the review's script under each policy. */
const EXPECTED_INJECTED: Record<AttackPolicy["id"], "Runs" | "Blocked"> = {
  none: "Runs",
  "unsafe-inline": "Runs",
  nonce: "Blocked",
};

/** Reads what the sequence shows under a policy: both verdicts and the last step. */
async function readSequence(page: Page, policy: AttackPolicy) {
  await page.goto("/#model");
  await choosePolicy(page, policy.label).click();
  await stepButton(page, OWN_SCRIPT_STEP).click();
  await expect(stepButton(page, OWN_SCRIPT_STEP)).toHaveAttribute("aria-current", "step");
  const own = await stepDetail(page).locator(".verdict").textContent();
  await stepButton(page, INJECTED_SCRIPT_STEP).click();
  await expect(stepButton(page, INJECTED_SCRIPT_STEP)).toHaveAttribute("aria-current", "step");
  const injected = await stepDetail(page).locator(".verdict").textContent();
  const last = stepButton(page, stepCount(policy));
  await last.click();
  await expect(last).toHaveAttribute("aria-current", "step");
  return {
    own,
    injected,
    lastLabel: (await last.getAttribute("aria-label")) ?? "",
    lastDetail: await stepDetail(page).locator("pre").innerText(),
  };
}

for (const id of ["none", "unsafe-inline"] as const)
  test(`Chromium runs the review's script and sends the cookie request, as the sequence shows: ${id}`, async ({
    page,
  }) => {
    const policy = attackPolicy(id);
    const shown = await readSequence(page, policy);
    expect(shown.own).toBe("Runs");
    expect(shown.injected).toBe(EXPECTED_INJECTED[id]);
    expect(shown.lastLabel).toContain("to evil.example");

    const traffic = await serveCheckout(page, policy);
    await page.goto(PAGE_URL);
    await expect.poll(() => traffic.evilRequests).toEqual(["https://evil.example/c?"]);
    expect(await page.evaluate(() => "__CONFIG__" in window)).toBe(true);
    await page.waitForLoadState("networkidle");
    expect(traffic.reports).toEqual([]);
  });

test("Chromium blocks the review's script and sends the report the sequence shows: nonce", async ({
  page,
}) => {
  const policy = attackPolicy("nonce");
  const shown = await readSequence(page, policy);
  expect(shown.own).toBe("Runs");
  expect(shown.injected).toBe(EXPECTED_INJECTED.nonce);
  expect(shown.lastLabel).toContain("POST report");
  expect(shown.lastDetail).toContain("Content-Type: application/csp-report");
  expect(shown.lastDetail).toContain("{");
  const shownReport = JSON.parse(
    shown.lastDetail.slice(shown.lastDetail.indexOf("{"), shown.lastDetail.lastIndexOf("}") + 1),
  );

  const traffic = await serveCheckout(page, policy);
  await page.goto(PAGE_URL);
  await expect.poll(() => traffic.reports.length).toBe(1);
  const [report] = traffic.reports;
  expect(report.contentType).toBe("application/csp-report");
  expect(JSON.parse(report.body ?? "null")).toEqual(shownReport);
  expect(await page.evaluate(() => "__CONFIG__" in window)).toBe(true);
  await page.waitForLoadState("networkidle");
  expect(traffic.reports).toHaveLength(1);
  expect(traffic.evilRequests).toEqual([]);
});

test("the sequence's console message for the nonce policy matches what Chromium prints", async ({
  page,
}) => {
  await page.goto("/#model");
  await choosePolicy(page, attackPolicy("nonce").label).click();
  await stepButton(page, INJECTED_SCRIPT_STEP).click();
  const detail = await stepDetail(page).locator("pre").innerText();
  expect(detail).toContain("Executing inline");
  const quote = detail.slice(detail.indexOf("Executing inline")).replace(/\s+/g, " ").trim();

  const messages: string[] = [];
  page.on("console", (msg) => messages.push(msg.text()));
  await serveCheckout(page, attackPolicy("nonce"));
  await page.goto(PAGE_URL);
  await expect.poll(() => messages).toContain(quote);
});

test.describe("the sequence's Back and Next buttons", () => {
  const totalSteps = stepCount(attackPolicy("none"));
  const back = (page: Page) => sequence(page).getByRole("button", { name: "← Back" });
  const next = (page: Page) => sequence(page).getByRole("button", { name: "Next →" });
  const count = (page: Page, n: number) => sequence(page).getByText(`Step ${n} of ${totalSteps}`);

  test.beforeEach(async ({ page }) => {
    await page.goto("/#model");
  });

  test("step forward with Enter and Space, and back again", async ({ page }) => {
    await next(page).focus();
    await page.keyboard.press("Enter");
    await expect(count(page, 2)).toBeVisible();
    await page.keyboard.press("Space");
    await expect(count(page, 3)).toBeVisible();
    await expect(stepButton(page, 3)).toHaveAttribute("aria-current", "step");
    await back(page).focus();
    await page.keyboard.press("Enter");
    await expect(count(page, 2)).toBeVisible();
    await expect(stepButton(page, 2)).toHaveAttribute("aria-current", "step");
  });

  test("stay disabled and keep focus at either end", async ({ page }) => {
    await expect(back(page)).toHaveAttribute("aria-disabled", "true");
    await back(page).focus();
    await page.keyboard.press("Enter");
    await expect(count(page, 1)).toBeVisible();
    await expect(back(page)).toBeFocused();

    await stepButton(page, totalSteps).click();
    await expect(next(page)).toHaveAttribute("aria-disabled", "true");
    await next(page).focus();
    await page.keyboard.press("Enter");
    await expect(count(page, totalSteps)).toBeVisible();
    await expect(next(page)).toBeFocused();
  });
});

test("the sequence's step detail is a polite live region with the step's title", async ({
  page,
}) => {
  await page.goto("/#model");
  await expect(stepDetail(page)).toHaveAttribute("aria-live", "polite");
  await stepButton(page, INJECTED_SCRIPT_STEP).click();
  await expect(stepDetail(page)).toContainText(`${INJECTED_SCRIPT_STEP}. Review's script`);
  await expect(stepButton(page, INJECTED_SCRIPT_STEP)).toHaveAccessibleName(
    /Review's script, in Browser, runs/,
  );
});

test("switching the sequence's policy keeps the reader on the same step", async ({ page }) => {
  await page.goto("/#model");
  const lastStep = stepCount(attackPolicy("none"));
  await stepButton(page, lastStep).click();
  await expect(stepDetail(page)).toContainText(`${lastStep}. GET evil.example`);
  await choosePolicy(page, attackPolicy("nonce").label).click();
  await expect(stepDetail(page)).toContainText(`${lastStep}. POST report`);
  await expect(stepButton(page, INJECTED_SCRIPT_STEP)).toHaveAccessibleName(
    /Review's script, in Browser, blocked/,
  );
});

const PHONE = { width: 375, height: 800 };
const NARROW_PHONE = { width: 360, height: 800 };
/** WCAG 2.5.5 target size. */
const MIN_TARGET_PX = 44;

/** Room for sub-pixel rounding and the step count's text width between Back and Next. */
const CENTRE_TOLERANCE_PX = 8;
const diagramFrame = (page: Page) =>
  sequence(page).getByRole("region", { name: "Sequence diagram" });

/**
 * What each step's arrow draws, read from computed styles. A step between lanes draws its
 * line as the arrow's bottom border; a step inside one lane draws a loop as ::before. Either
 * way the arrowhead is the ::after triangle: a border in the arrow's colour on the side it
 * points away from (left for a rightward arrow, right for a leftward arrow or a loop).
 * left and right span the arrow and its arrowhead.
 */
const arrowGeometry = (page: Page) =>
  sequence(page)
    .locator(".seq__arrow")
    .evaluateAll((arrows) =>
      arrows.map((arrow) => {
        const style = getComputedStyle(arrow);
        const loop = getComputedStyle(arrow, "::before");
        const head = getComputedStyle(arrow, "::after");
        // A pseudo-element is drawn only when its content is set, whatever its borders say.
        const isGenerated = (pseudo: CSSStyleDeclaration) => pseudo.content !== "none";
        const hasArrowColourBorder = (width: string, color: string) =>
          parseFloat(width) > 0 && color === style.color;
        const hasLine = arrow.classList.contains("seq__arrow--self")
          ? isGenerated(loop) &&
            hasArrowColourBorder(loop.borderTopWidth, loop.borderTopColor) &&
            hasArrowColourBorder(loop.borderRightWidth, loop.borderRightColor) &&
            hasArrowColourBorder(loop.borderBottomWidth, loop.borderBottomColor)
          : hasArrowColourBorder(style.borderBottomWidth, style.borderBottomColor);
        const hasHead =
          isGenerated(head) &&
          (arrow.classList.contains("seq__arrow--right")
            ? hasArrowColourBorder(head.borderLeftWidth, head.borderLeftColor)
            : hasArrowColourBorder(head.borderRightWidth, head.borderRightColor));
        const box = arrow.getBoundingClientRect();
        const headLeft = box.left + parseFloat(head.left);
        const headRight =
          headLeft + parseFloat(head.borderLeftWidth) + parseFloat(head.borderRightWidth);
        return {
          name: arrow.getAttribute("aria-label"),
          hasLine,
          hasHead,
          left: Math.min(box.left, headLeft),
          right: Math.max(box.right, headRight),
        };
      }),
    );

for (const colorScheme of ["light", "dark"] as const)
  test.describe(`the sequence, ${colorScheme}`, () => {
    test.use({ colorScheme });

    test("fits a 375 px screen with 44 px buttons", async ({ page }) => {
      await page.setViewportSize(PHONE);
      await page.goto("/#model");
      await expect(diagramFrame(page)).toBeVisible();
      const pageOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(pageOverflow).toBe(0);
      expect(await diagramFrame(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
      const buttons = await sequence(page).getByRole("button").all();
      // Every step, Back, Next and every policy.
      expect(buttons.length).toBeGreaterThanOrEqual(
        stepCount(attackPolicy("none")) + 2 + ATTACK_POLICIES.length,
      );
      const targets = await Promise.all(
        buttons.map(async (button) => ({
          name: (await button.getAttribute("aria-label")) ?? (await button.innerText()),
          box: await button.boundingBox(),
        })),
      );
      const undersized = targets
        .filter(({ box }) => !box || box.width < MIN_TARGET_PX || box.height < MIN_TARGET_PX)
        .map(({ name, box }) => `${name}: ${box?.width}x${box?.height}`);
      expect(undersized).toEqual([]);
    });

    for (const policy of ATTACK_POLICIES)
      test(`draws every step's arrow inside the diagram on a 360 px screen: ${policy.id}`, async ({
        page,
      }) => {
        await page.setViewportSize(NARROW_PHONE);
        await page.goto("/#model");
        await choosePolicy(page, policy.label).click();
        await expect(choosePolicy(page, policy.label)).toHaveAttribute("aria-pressed", "true");
        const frame = (await diagramFrame(page).boundingBox())!;
        const arrows = await arrowGeometry(page);
        expect(arrows).toHaveLength(stepCount(policy));
        for (const arrow of arrows) {
          expect(arrow.hasLine, `${arrow.name}: line`).toBe(true);
          expect(arrow.hasHead, `${arrow.name}: arrowhead`).toBe(true);
          expect(arrow.left, `${arrow.name}: left edge`).toBeGreaterThanOrEqual(frame.x);
          expect(arrow.right, `${arrow.name}: right edge`).toBeLessThanOrEqual(
            frame.x + frame.width,
          );
        }
      });

    test("centres Back and Next on the diagram's axis", async ({ page }) => {
      await page.goto("/#model");
      const panel = (await diagramFrame(page).boundingBox())!;
      const back = (await sequence(page).getByRole("button", { name: "← Back" }).boundingBox())!;
      const next = (await sequence(page).getByRole("button", { name: "Next →" }).boundingBox())!;
      const controlsCentre = (back.x + next.x + next.width) / 2;
      expect(Math.abs(controlsCentre - (panel.x + panel.width / 2))).toBeLessThan(
        CENTRE_TOLERANCE_PX,
      );
    });

    test("puts Back and Next above the diagram and the policies below the step detail", async ({
      page,
    }) => {
      await page.setViewportSize(PHONE);
      await page.goto("/#model");
      const top = async (locator: ReturnType<typeof diagramFrame>) =>
        (await locator.boundingBox())!.y;
      const order = [
        await top(sequence(page).getByRole("button", { name: "← Back" })),
        await top(diagramFrame(page)),
        await top(stepDetail(page)),
        await top(sequence(page).getByRole("group", { name: "Policy" })),
      ];
      expect(order).toEqual([...order].sort((x, y) => x - y));
    });
  });

test("the intro says to start with no policy, then try the policies at the bottom", async ({
  page,
}) => {
  await page.goto("/#model");
  await expect(
    page
      .locator("#model")
      .getByText(/with no policy first, using Back and Next.* Then try the policies at the bottom/),
  ).toBeVisible();
});

test("the sequence opens on No policy", async ({ page }) => {
  await page.goto("/#model");
  await expect(choosePolicy(page, attackPolicy("none").label)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("the policy picker's caption is hidden from screen readers, which hear the group name", async ({
  page,
}) => {
  await page.goto("/#model");
  const group = sequence(page).getByRole("group", { name: "Policy" });
  await expect(group.getByText("Compare policies")).toHaveAttribute("aria-hidden", "true");
});

test("the sequence is a labelled panel with Next as the primary button", async ({ page }) => {
  await page.goto("/#model");
  await expect(sequence(page).getByText("Interactive diagram")).toBeVisible();
  const background = (name: string) =>
    sequence(page)
      .getByRole("button", { name })
      .evaluate((el) => getComputedStyle(el).backgroundColor);
  const accent = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--accent").trim(),
  );
  const toRgb = (hex: string) =>
    `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;
  expect(await background("Next →")).toBe(toRgb(accent));
  expect(await background("← Back")).not.toBe(toRgb(accent));
});
