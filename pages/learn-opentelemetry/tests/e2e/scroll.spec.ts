import { expect, test, type Locator, type Page } from "@playwright/test";

// An interaction must keep the reader where they are; only a section link may scroll.

const VIEWPORTS = [
  { name: "desktop", size: { width: 1280, height: 720 } },
  { name: "phone", size: { width: 390, height: 844 } },
];

const WIDGETS = [
  { name: "the trace builder with the before switch", hash: "before", figure: ".builder" },
  { name: "the trace builder with the context switches", hash: "context", figure: ".builder" },
  { name: "the trace builder with the sampler choices", hash: "sampling", figure: ".builder" },
  { name: "the SDK pipeline inspector", hash: "sdk", figure: ".inspector" },
  { name: "the Collector pipeline playground", hash: "collector", figure: ".playground" },
];

const scrollY = (page: Page) => page.evaluate(() => window.scrollY);
const afterRender = (page: Page) =>
  page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );

/** Uses a control the way a reader would and returns false when it cannot be used. */
async function use(control: Locator): Promise<boolean> {
  if (!(await control.isEnabled())) return false;
  const tag = await control.evaluate((el) => el.tagName);
  if (tag === "SELECT") {
    const values = await control
      .locator("option")
      .evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value));
    const current = await control.inputValue();
    await control.selectOption(values.find((v) => v !== current) ?? current);
  } else {
    await control.click();
  }
  return true;
}

for (const { name: viewport, size } of VIEWPORTS) {
  test.describe(`on ${viewport}`, () => {
    test.use({ viewport: size });

    for (const widget of WIDGETS) {
      test(`${widget.name} keeps the reader in place`, async ({ page }) => {
        await page.goto(`/#${widget.hash}`);
        const controls = page
          .locator(widget.figure)
          .locator("button, input[type=checkbox], input[type=radio], select");
        const count = await controls.count();
        expect(count).toBeGreaterThan(0);
        let used = 0;
        for (let i = 0; i < count; i++) {
          const control = controls.nth(i);
          await control.scrollIntoViewIfNeeded();
          await afterRender(page);
          const before = await scrollY(page);
          if (!(await use(control))) continue;
          await afterRender(page);
          expect(await scrollY(page), `control ${i} of ${widget.figure}`).toBe(before);
          used++;
        }
        expect(used).toBeGreaterThan(0);
      });
    }
  });
}
