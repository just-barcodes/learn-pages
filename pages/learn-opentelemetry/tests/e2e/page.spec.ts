import { expect, test, type Page } from "@playwright/test";
import { SECTION_IDS } from "../../src/route";

const HEADING = "OpenTelemetry: one trace, end to end";
const toc = (page: Page) => page.getByRole("navigation", { name: "Sections" });

test("contents links switch sections, update the hash, move focus and work with Back", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    toc(page).getByRole("link", { name: "One request, three services" }),
  ).toHaveAttribute("aria-current", "page");
  await toc(page).getByRole("link", { name: "Sampling" }).click();
  await expect(page).toHaveURL(/#sampling$/);
  const heading = page.getByRole("heading", { level: 1, name: "Sampling" });
  await expect(heading).toBeFocused();
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: HEADING })).toBeVisible();
});

test("a deep link opens its section and an unknown hash the first", async ({ page }) => {
  await page.goto("/#collector");
  await expect(page.getByRole("heading", { level: 1, name: "The Collector" })).toBeVisible();
  await page.goto("/#nope");
  // A hash-only goto does not reload; reload so the unknown hash is read on a fresh load.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: HEADING })).toBeVisible();
});

test("the first Tab reaches a skip button that moves focus to the section heading", async ({
  page,
}) => {
  await page.goto("/#sdk");
  // Tab before React renders would move focus past an empty body.
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.keyboard.press("Tab");
  const skip = page.getByRole("button", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await skip.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await expect(page).toHaveURL(/#sdk$/);
});

test("previous and next links walk the sections", async ({ page }) => {
  await page.goto("/#before");
  await page.getByRole("link", { name: /^Next/ }).click();
  await expect(page).toHaveURL(/#sdk$/);
  await page.getByRole("link", { name: /^Previous/ }).click();
  await expect(page).toHaveURL(/#before$/);
});

test("the theme switch changes the theme and keeps it after reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await page.getByRole("button", { name: "Dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Light theme" })).toBeVisible();
});

/** Waits until the page sees the emulated color scheme, so its change listener has run. */
async function emulateScheme(page: Page, colorScheme: "light" | "dark") {
  await page.emulateMedia({ colorScheme });
  await page.waitForFunction(
    (dark) => window.matchMedia("(prefers-color-scheme: dark)").matches === dark,
    colorScheme === "dark",
  );
  // Media query change events fire in a rendering step, before animation frame callbacks.
  await page.evaluate(() => new Promise(requestAnimationFrame));
}

test("the theme follows the system until the reader picks one", async ({ page }) => {
  const html = page.locator("html");
  await emulateScheme(page, "light");
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(html).toHaveAttribute("data-theme", "light");
  await emulateScheme(page, "dark");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Light theme" }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
  // After a reload only the stored choice remembers the pick.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(html).toHaveAttribute("data-theme", "light");
  await emulateScheme(page, "light");
  await emulateScheme(page, "dark");
  await expect(html).toHaveAttribute("data-theme", "light");
});

test("the theme switch works when storage is blocked", async ({ page }) => {
  await page.addInitScript(() => {
    const blocked = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    Storage.prototype.getItem = blocked;
    Storage.prototype.setItem = blocked;
  });
  const html = page.locator("html");
  await emulateScheme(page, "light");
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Dark theme" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Light theme" })).toBeVisible();
  await emulateScheme(page, "dark");
  await emulateScheme(page, "light");
  await expect(html).toHaveAttribute("data-theme", "dark");
});

test("the before switch splits the request into two backends", async ({ page }) => {
  await page.goto("/#before");
  await expect(page.getByText("1 trace.")).toBeVisible();
  await page.getByLabel(/Before OpenTelemetry/).check();
  await expect(page.getByText("2 traces in two backends.")).toBeVisible();
  await expect(page.getByText("X-B3-TraceId: 4bf92f3577b34da6a3ce929d0e0e4736")).toBeVisible();
});

test("lost context shows up as separate traces", async ({ page }) => {
  await page.goto("/#context");
  await page.getByLabel("email consumer does not extract context").check();
  await expect(page.getByText("2 traces.")).toBeVisible();
  await expect(page.getByText("(context lost at the queue)")).toBeVisible();
  await page.getByRole("button", { name: "Reset to the intact request" }).click();
  await expect(page.getByLabel("email consumer does not extract context")).not.toBeChecked();
  await expect(page.getByText("1 trace.")).toBeVisible();
});

test("a sampler that ignores the parent leaves spans without their parent", async ({ page }) => {
  await page.goto("/#sampling");
  await page.getByLabel("in the other 90%").check();
  await expect(
    page.getByText("No spans exported. All 7 spans carry sampled flag 00."),
  ).toBeVisible();
  await page.getByLabel(/which ignores the parent/).check();
  await expect(page.getByText("1 trace, 2 spans not exported (sampled flag 00).")).toBeVisible();
  await expect(page.getByText("(parent never arrives)")).toBeVisible();
});

test("the pipeline inspector shows where spans are lost", async ({ page }) => {
  await page.goto("/#sdk");
  const figure = page.locator(".inspector");
  await expect(figure.getByText("300 spans received")).toBeVisible();
  await figure.getByLabel("App calls shutdown before it exits").uncheck();
  await expect(figure.getByText("300 still queued at exit")).toBeVisible();
  await figure.getByRole("button", { name: /^OTLP exporter/ }).click();
  await expect(figure.getByText(/No export call was made/)).toBeVisible();
  await figure.getByLabel("Exporter endpoint reachable").uncheck();
  await figure.getByLabel("App calls shutdown before it exits").check();
  await figure.getByRole("button", { name: /^Span processor/ }).click();
  await expect(
    figure.getByText("That call hangs until the 30-second export timeout."),
  ).toBeVisible();
  await figure.getByLabel("App calls shutdown before it exits").uncheck();
  await figure.getByLabel("Spans ended in one second").selectOption("3000");
  await expect(figure.getByText("440 dropped, queue full", { exact: false })).toBeVisible();
  await expect(
    figure.getByText(/An export call starts and hangs until the 30-second export timeout/),
  ).toBeVisible();
  await figure.getByLabel("SDK installed and registered").uncheck();
  await expect(figure.locator(".stage__count").filter({ hasText: /^none$/ })).toHaveCount(3);
  await figure.getByRole("button", { name: /^API: start and end span/ }).click();
  await expect(figure.getByText(/No TracerProvider is registered/)).toBeVisible();
});

test("the collector playground builds the pipeline and shows what each exporter sends", async ({
  page,
}) => {
  await page.goto("/#collector");
  const figure = page.locator(".playground");
  await figure.getByRole("checkbox", { name: /^attributes\/drop-password/ }).check();
  await figure.getByRole("checkbox", { name: /^tail_sampling/ }).check();
  await figure.getByLabel("otlp_http/vendor").check();
  await expect(figure.locator(".yaml")).toContainText(
    "processors: [memory_limiter, attributes/drop-password, tail_sampling]",
  );
  await expect(figure.locator(".flow__out")).toHaveCount(2);
  await expect(figure.locator(".flow__out").first()).toContainText(
    "5 of 20 requests (35 spans), 3 with an error, no app.password",
  );
  await figure.getByRole("button", { name: "Move tail_sampling up" }).click();
  await expect(figure.getByRole("button", { name: "Move tail_sampling up" })).toBeFocused();
  await expect(figure.locator(".yaml")).toContainText(
    "processors: [memory_limiter, tail_sampling, attributes/drop-password]",
  );
  const status = figure.locator(".flow .visually-hidden");
  await expect(status).toContainText(
    "Pipeline: memory_limiter, tail_sampling, attributes/drop-password.",
  );
  await figure.getByRole("button", { name: "Move memory_limiter down" }).click();
  await expect(figure.getByRole("button", { name: "Move memory_limiter down" })).toBeFocused();
  await expect(status).toContainText(
    "Pipeline: tail_sampling, memory_limiter, attributes/drop-password.",
  );
  await figure.getByLabel("otlp_grpc/tempo").uncheck();
  await figure.getByLabel("otlp_http/vendor").uncheck();
  await expect(figure.locator(".flow__error")).toContainText("refuses to start");
});

test("the tail_sampling policies change what the exporter sends", async ({ page }) => {
  await page.goto("/#collector");
  const figure = page.locator(".playground");
  const keepErrors = figure.getByLabel("Keep every trace with an error");
  await expect(keepErrors).toBeDisabled();
  await figure.getByRole("checkbox", { name: /^tail_sampling/ }).check();
  await expect(keepErrors).toBeEnabled();
  await figure.getByLabel("Keep this share of all traces").selectOption("50");
  await keepErrors.uncheck();
  await expect(figure.locator(".flow__out")).toContainText(
    "10 of 20 requests (70 spans), 1 with an error",
  );
});

test("presets set the inputs and show which one is active", async ({ page }) => {
  await page.goto("/#sdk");
  const figure = page.locator(".inspector");
  const reset = figure.getByRole("button", { name: "Reset to default" });
  await expect(reset).toHaveAttribute("aria-pressed", "true");
  await figure.getByRole("button", { name: "Endpoint down during a burst" }).click();
  await expect(figure.getByText("440 dropped, queue full", { exact: false })).toBeVisible();
  await expect(reset).toHaveAttribute("aria-pressed", "false");
  await reset.click();
  await expect(figure.getByText("300 spans received")).toBeVisible();

  await page.goto("/#collector");
  const playground = page.locator(".playground");
  await playground.getByRole("button", { name: "No exporter" }).click();
  await expect(playground.locator(".flow__error")).toContainText("refuses to start");
  await playground.getByRole("button", { name: "memory_limiter last" }).click();
  await expect(playground.locator(".flow__note")).toContainText("memory_limiter is not first");
});

test("no section is wider than a 390 px phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const id of SECTION_IDS) {
    await page.goto(`/#${id}`);
    await expect(page.locator(`.toc a[href="#${id}"]`)).toHaveAttribute("aria-current", "page");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, id).toBe(0);
  }
});

test("the page heading never leaves one word alone on its last line", async ({ page }) => {
  await page.goto("/");
  const heading = page.getByRole("heading", { level: 1, name: HEADING });
  for (const width of [320, 390, 600, 768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(heading).toBeVisible();
    // Group the words by the line they render on and count the words on the last one.
    const lastLineWords = await heading.evaluate(async (h) => {
      await document.fonts.ready;
      const text = h.firstChild as Text;
      const range = document.createRange();
      const tops = [...text.data.matchAll(/\S+/g)].map((word) => {
        range.setStart(text, word.index);
        range.setEnd(text, word.index + word[0].length);
        return Math.round(range.getClientRects()[0].top);
      });
      return tops.filter((top) => top === tops.at(-1)).length;
    });
    expect(lastLineWords, `${width} px`).toBeGreaterThan(1);
  }
});

test("every section is reachable by keyboard from the contents", async ({ page }) => {
  await page.goto("/");
  const link = toc(page).getByRole("link", { name: "Pitfalls" });
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Pitfalls" })).toBeFocused();
});
