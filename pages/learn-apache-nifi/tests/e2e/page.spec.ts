import { expect, test } from '@playwright/test'
import { SECTIONS } from '../../src/sections'
import { PHONE, SMALL_PHONE, NARROWEST } from '../viewports'

// Page-level behaviour: anchors, the theme switch, the phone layout and touch targets.

test('a section link in the URL opens that section', async ({ page }) => {
  await page.goto('/#cluster')
  await expect(page.getByRole('heading', { level: 2, name: 'The central cluster' })).toBeInViewport()
})

test('the jump list reaches every section', async ({ page }) => {
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'On this page' })
  await expect(nav.getByRole('link')).toHaveCount(SECTIONS.length)
  for (const s of SECTIONS) await expect(page.locator(`section#${s.id} h2`)).toHaveText(s.heading)
  // App.tsx renders the sections by hand; they must come in the order of the jump list.
  const ids = SECTIONS.map((s) => s.id)
  const rendered = await page.locator('section[id]').evaluateAll((els) => els.map((e) => e.id))
  expect(rendered.filter((id) => ids.includes(id))).toEqual(ids)
})

test('the theme switch flips the palette and remembers it', async ({ page }) => {
  await page.goto('/')
  const html = page.locator('html')
  const before = await html.getAttribute('data-theme')
  await page.getByRole('button', { name: /Switch to (dark|light) theme/ }).click()
  await expect(html).not.toHaveAttribute('data-theme', before!)
  await page.reload()
  await expect(html).not.toHaveAttribute('data-theme', before!)
})

test('Link down works with the keyboard alone', async ({ page }) => {
  await page.goto('/#link-down')
  const sim = page.getByRole('region', { name: 'Site 14’s collector' })
  await sim.getByRole('button', { name: 'Link down six hours' }).focus()
  await page.keyboard.press('Enter')
  const plus = sim.getByRole('button', { name: '+30 min' })
  for (let i = 0; i < 20 && !(await plus.evaluate((b) => b === document.activeElement)); i++) {
    await page.keyboard.press('Tab')
  }
  await expect(plus).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(sim.getByRole('region', { name: 'What just happened' })).toContainText('+30 min: the clock moved')
})

for (const colorScheme of ['light', 'dark'] as const) {
  for (const viewport of [NARROWEST, SMALL_PHONE, PHONE]) {
    test.describe(`${colorScheme}, ${viewport.width} px`, () => {
      test.use({ colorScheme, viewport, hasTouch: true, isMobile: true })

      test('the page does not scroll sideways', async ({ page }) => {
        await page.goto('/', { waitUntil: 'networkidle' })
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        expect(overflow).toBeLessThanOrEqual(0)
      })

      test('every touch target is at least 44 px on a touch screen', async ({ page }) => {
        await page.goto('/')
        const small = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>('button, select, .jump a, h2 a, summary, .source-group a')]
            .filter((el) => el.offsetParent !== null)
            .map((el) => ({ text: el.textContent?.trim().slice(0, 30), rect: el.getBoundingClientRect() }))
            .filter(({ rect }) => rect.height < 44 || rect.width < 44)
            .map(({ text, rect }) => `${text}: ${Math.round(rect.width)}x${Math.round(rect.height)}`),
        )
        expect(small).toEqual([])
      })
    })
  }
}
