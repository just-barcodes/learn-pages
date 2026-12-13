import { expect, test, type Page } from '@playwright/test';

// The page's main interaction: the "From a chat box to a full agent" tabs.
const FIRST_TAB = '1 · LLM chat';
const SECOND_TAB = '2 · Simple agent (tools)';
const LAST_TAB = '6 · Protocols';

/** The tab with this label is focused, selected, and its panel is the one shown. */
async function expectActive(page: Page, label: string) {
  const tab = page.getByRole('tab', { name: label });
  await expect(tab).toBeFocused();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: label })).toBeVisible();
  // Exactly one tab is selected, one panel shown, and only the selected tab is in the Tab order.
  await expect(page.getByRole('tab', { selected: true })).toHaveCount(1);
  await expect(page.getByRole('tabpanel')).toHaveCount(1);
  await expect(tab).toHaveAttribute('tabindex', '0');
  await expect(page.locator('[role="tab"][tabindex="0"]')).toHaveCount(1);
}

test('clicking a tab shows its panel', async ({ page }) => {
  await page.goto('/');
  const firstTab = page.getByRole('tab', { name: FIRST_TAB });
  const secondTab = page.getByRole('tab', { name: SECOND_TAB });
  await expect(firstTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: FIRST_TAB })).toBeVisible();

  await secondTab.click();
  await expect(secondTab).toHaveAttribute('aria-selected', 'true');
  await expect(firstTab).toHaveAttribute('aria-selected', 'false');
  await expect(page.getByRole('tabpanel', { name: SECOND_TAB })).toBeVisible();
  await expect(page.getByRole('tabpanel', { name: FIRST_TAB })).toHaveCount(0);
});

const keyCases = [
  { key: 'ArrowRight', from: FIRST_TAB, to: SECOND_TAB },
  { key: 'ArrowLeft', from: FIRST_TAB, to: LAST_TAB },
  { key: 'ArrowRight', from: LAST_TAB, to: FIRST_TAB },
  { key: 'End', from: FIRST_TAB, to: LAST_TAB },
  { key: 'Home', from: LAST_TAB, to: FIRST_TAB },
];

for (const { key, from, to } of keyCases) {
  test(`${key} from "${from}" selects "${to}"`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('tab', { name: from }).click();
    await page.keyboard.press(key);
    await expectActive(page, to);
  });
}
