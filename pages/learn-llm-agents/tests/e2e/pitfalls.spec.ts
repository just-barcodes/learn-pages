import { expect, test, type Page } from '@playwright/test';

// The "Common misunderstandings" section: reached from the hero, linkable as #pitfalls,
// and each item links to the tab above that shows why.

const ITEM_COUNT = 5;
/** Tab presses allowed from the section start to the first item's tab link. */
const MAX_TABS_TO_LINK = 5;
const PHONE_VIEWPORT = { width: 390, height: 844 };

function pitfallsSection(page: Page) {
  return page.getByRole('region', { name: 'Common misunderstandings' });
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} colour scheme`, () => {
    test.use({ colorScheme });

    test('the hero link scrolls to the section', async ({ page }) => {
      await page.goto('/');
      await page.getByRole('link', { name: 'common misunderstandings' }).click();
      await expect(page).toHaveURL(/#pitfalls$/);
      await expect(
        pitfallsSection(page).getByRole('heading', {
          level: 2,
          name: 'Common misunderstandings',
        }),
      ).toBeInViewport();
      await expect(pitfallsSection(page).getByRole('article')).toHaveCount(ITEM_COUNT);
    });

    test('works by keyboard alone, from the hero link to a tab', async ({ page }) => {
      await page.goto('/');
      await page.getByRole('link', { name: 'common misunderstandings' }).focus();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/#pitfalls$/);

      // Following the link moves the Tab starting point to the section, so a few Tab
      // presses (past any glossary terms) reach the first item's link to its tab.
      const link = pitfallsSection(page)
        .getByRole('article')
        .first()
        .getByRole('link', { name: '1 · LLM chat' });
      for (let i = 0; i < MAX_TABS_TO_LINK; i++) {
        await page.keyboard.press('Tab');
        if (await link.evaluate((el) => el === document.activeElement)) break;
      }
      await expect(link).toBeFocused();
      await page.keyboard.press('Enter');

      const tab = page.getByRole('tab', { name: '1 · LLM chat' });
      await expect(page).toHaveURL(/#tab-chat$/);
      await expect(tab).toHaveAttribute('aria-selected', 'true');
      await expect(tab).toBeFocused();
      await expect(tab).toBeInViewport();
    });
  });
}

test('a tab link selects its tab after another tab was chosen by hand', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('tab', { name: '3 · Retrieval (RAG)' }).click();
  await expect(page).toHaveURL(/#tab-rag$/);
  await pitfallsSection(page).getByRole('link', { name: '1 · LLM chat' }).click();
  await expect(page.getByRole('tab', { name: '1 · LLM chat' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('tabpanel', { name: '1 · LLM chat' })).toBeVisible();
});

test('every item links a tab that exists', async ({ page }) => {
  await page.goto('/');
  const links = pitfallsSection(page).locator('a[href^="#tab-"]');
  await expect(links).toHaveCount(ITEM_COUNT);
  for (const link of await links.all()) {
    const href = await link.getAttribute('href');
    await expect(page.locator(`[role="tab"]${href}`)).toHaveCount(1);
  }
});

test('loading the page at #pitfalls scrolls to the section', async ({ page }) => {
  await page.goto('/#pitfalls');
  await expect(
    pitfallsSection(page).getByRole('heading', {
      level: 2,
      name: 'Common misunderstandings',
    }),
  ).toBeInViewport();
});

test('loading the page with a tab hash opens and shows that tab', async ({ page }) => {
  await page.goto('/#tab-safety');
  const tab = page.getByRole('tab', { name: '5 · Safety & limits' });
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await expect(tab).toBeInViewport();
});

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`on a phone, ${colorScheme} colour scheme`, () => {
    test.use({ colorScheme, viewport: PHONE_VIEWPORT, hasTouch: true, isMobile: true });

    test('the section fits the screen width', async ({ page }) => {
      await page.goto('/#pitfalls');
      await expect(pitfallsSection(page)).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      const articles = pitfallsSection(page).getByRole('article');
      await expect(articles).toHaveCount(ITEM_COUNT);
      for (const article of await articles.all()) {
        const box = await article.boundingBox();
        expect(box).not.toBeNull();
        if (!box) return;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(PHONE_VIEWPORT.width);
      }
    });
  });
}
