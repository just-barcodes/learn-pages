import { expect, test, type Locator, type Page } from "@playwright/test";

// Using a widget must leave the reader where they are: no scroll, and the control they used stays
// under the pointer. Only a link to another section may move the page.

const WIDTHS = [
  { name: "desktop", viewport: { width: 1280, height: 800 } },
  { name: "phone", viewport: { width: 390, height: 844 } },
];

/** Centres the control, acts on it, and checks that neither the page nor the control moved. */
async function staysPut(page: Page, control: Locator, act: (control: Locator) => Promise<void>) {
  await control.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const before = await position(page, control);
  await act(control);
  // Let React render and any scroll anchoring settle before measuring.
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
  expect(await position(page, control)).toEqual(before);
}

async function position(page: Page, control: Locator) {
  const top = await control.evaluate((el) => Math.round(el.getBoundingClientRect().top));
  return { scrollY: await page.evaluate(() => Math.round(scrollY)), top };
}

const click = (c: Locator) => c.click();

for (const { name, viewport } of WIDTHS) {
  test.describe(name, () => {
    test.use({ viewport });

    test("stepping through the run trace keeps the page still", async ({ page }) => {
      await page.goto("/#run");
      const next = page.getByRole("button", { name: "Next step" });
      for (let i = 0; i < 10; i++) await staysPut(page, next, click);
      await staysPut(page, page.getByRole("button", { name: "Previous step" }), click);
      await staysPut(page, page.getByLabel(/"live-restore": true/), (c) => c.check());
      await staysPut(page, next, click);
      await staysPut(page, page.getByRole("button", { name: "systemctl restart docker" }), click);
      await staysPut(page, page.getByRole("button", { name: "Start over" }), click);
      const podman = page.getByRole("button", { name: "podman run (rootless)" });
      await staysPut(page, podman, click);
      for (let i = 0; i < 7; i++) await staysPut(page, next, click);
      await staysPut(page, page.getByRole("button", { name: "docker run", exact: true }), click);
    });

    test("the isolation dial's presets and flags keep the page still", async ({ page }) => {
      await page.goto("/#kernel-dial");
      const presets = page.getByRole("group", { name: "Presets" }).getByRole("button");
      for (const preset of await presets.all()) await staysPut(page, preset, click);
      const reset = page.getByRole("button", { name: "Reset" });
      await staysPut(page, reset, click);
      for (const flag of await page.locator(".dial input[type=checkbox]").all()) {
        await staysPut(page, flag, (c) => c.check());
      }
      await staysPut(page, reset, click);
    });

    test("the layer builder keeps the page still", async ({ page }) => {
      await page.goto("/#images-build");
      const build = page.getByRole("button", { name: /docker build/ });
      await staysPut(page, page.getByRole("button", { name: /^Touch nginx.conf/ }), click);
      await staysPut(page, build, click);
      await staysPut(
        page,
        page.getByRole("button", { name: "Edit the content of site/index.html" }),
        click,
      );
      await staysPut(page, build, click);
      await staysPut(page, page.getByRole("button", { name: /docker push/ }), click);
      await staysPut(page, page.getByLabel("Dockerfile"), (c) =>
        c.fill("FROM nginx:1.27\nRUNN true\n"),
      );
      await staysPut(page, build, click);
      await staysPut(page, page.locator(".builder").getByRole("button", { name: "Reset" }), click);
    });

    test("a stack box for a section in view keeps the page still", async ({ page }) => {
      await page.goto("/#run");
      await staysPut(page, page.locator(".stack .box-kernel"), click);
      await expect(page).toHaveURL(/#kernel$/);
    });

    test("a tab keeps the page still when the new section's heading is in view", async ({
      page,
    }) => {
      await page.goto("/#run");
      const tab = page.locator(".tabs a[href='#kernel']");
      await tab.evaluate((el) => el.scrollIntoView({ block: "start" }));
      const before = await position(page, tab);
      const heading = page.locator("#panel-h");
      const headingInView = await heading.evaluate(
        (el) => el.getBoundingClientRect().bottom <= innerHeight,
      );
      await tab.click();
      await expect(heading).toHaveText("The kernel pieces");
      if (headingInView) expect(await position(page, tab)).toEqual(before);
      await expect(tab).toBeInViewport();
      await expect(heading).toBeInViewport();
    });
  });
}

test("a link to a section out of view still scrolls to it", async ({ page }) => {
  await page.goto("/#run");
  await page.getByRole("link", { name: "Next: The kernel pieces" }).click();
  await expect(page.locator("#panel-h")).toBeInViewport();
});
