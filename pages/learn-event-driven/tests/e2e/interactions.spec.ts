import { expect, test, type Page } from '@playwright/test'
import { SECTIONS } from '../../src/sections'

// The browser tests, driven the way a reader drives the page. The unit tests cover the models;
// these check what a reader sees after a control, a link or a resize, and where focus lands.

test('the guide starts with why services send messages', async ({ page }) => {
  await page.goto('/')
  const guide = page.getByRole('navigation', { name: 'Sections' }).getByRole('list').first()
  const firstGuideLink = guide.getByRole('link').first()
  await expect(firstGuideLink).toHaveText('Why services send messages')
  await expect(firstGuideLink).toHaveAttribute('href', '#/why-messages')
})

test('the guide link to the database streaming chapter opens it and moves focus to its heading', async ({ page }) => {
  const heading = SECTIONS.find((s) => s.id === 'cdc')!.heading
  await page.goto('/')
  const guide = page.getByRole('navigation', { name: 'Sections' }).getByRole('list').first()
  await guide.getByRole('link', { name: heading }).click()
  await expect(page).toHaveURL(/#\/cdc$/)
  await expect(page.getByRole('heading', { level: 2, name: heading })).toBeFocused()
  await expect(
    page.getByRole('figure', { name: 'The shipments table copied to the analytics warehouse' }),
  ).toBeVisible()
})

test('the opening shows the goals on the first section and not on the second', async ({ page }) => {
  const goals = page.getByRole('heading', { level: 2, name: 'After this page you can' })
  await page.goto(`/#/${SECTIONS[0].id}`)
  await expect(goals).toBeVisible()
  await page.goto(`/#/${SECTIONS[1].id}`)
  // Wait for the second section to render, so the absence check below is not vacuous.
  await expect(page.locator('.section-heading')).toHaveId(`h-${SECTIONS[1].id}`)
  await expect(goals).toHaveCount(0)
})

test('the scan channel shows a late data team reading everything from a log and nothing from a queue', async ({
  page,
}) => {
  await page.goto('/#/channels')
  const channel = page.getByRole('figure', { name: 'Scan channel' })
  await expect(channel.getByText('A queue deletes on ack, so nothing is left to read.')).toBeVisible()
  await channel.getByRole('button', { name: 'Log', exact: true }).click()
  await expect(channel.getByText(/it reads all 12/)).toBeVisible()
  await expect(channel.getByRole('heading', { name: /data-team 12 scans/ })).toBeVisible()
})

test.describe('the scan channel controls', () => {
  const channelOn = (page: Page) => page.getByRole('figure', { name: 'Scan channel' })

  test('disable the log-only settings on a queue', async ({ page }) => {
    await page.goto('/#/channels')
    const partitions = channelOn(page).getByRole('group', { name: 'Partitions' })
    await channelOn(page).getByRole('button', { name: 'Log', exact: true }).click()
    await expect(partitions.getByRole('button').first()).toBeEnabled()
    await channelOn(page).getByRole('button', { name: 'Queue', exact: true }).click()
    await expect(partitions.getByRole('button').first()).toBeDisabled()
  })

  test('lose parcel order on a log without a key', async ({ page }) => {
    await page.goto('/#/ordering')
    const hot = channelOn(page).getByText(/so its partition is hot/)
    await expect(hot).toBeVisible()
    const none = channelOn(page).getByRole('group', { name: 'Partition key' }).getByRole('button', { name: 'none' })
    await none.click()
    await expect(none).toHaveAttribute('aria-pressed', 'true')
    await expect(hot).toHaveCount(0)
    await expect(channelOn(page).getByText(/A log keeps order only within a partition/)).toBeVisible()
  })

  test('show a dead-letter lane when the poison scan is dead-lettered', async ({ page }) => {
    await page.goto('/#/failures')
    await channelOn(page).getByRole('button', { name: 'Retry, then dead-letter' }).click()
    await expect(channelOn(page).getByRole('heading', { name: /scans\.DLT 1 scan$/ })).toBeVisible()
  })
})

test.describe('the crash point', () => {
  const tallyValue = (page: Page, term: string) =>
    page.getByRole('figure', { name: 'Crash point' }).locator('.tally div', { hasText: term }).locator('dd')

  test.beforeEach(async ({ page }) => {
    await page.goto('/#/delivery')
  })

  test('starts with a duplicate SMS when the handler dies before acknowledging', async ({ page }) => {
    await expect(tallyValue(page, 'SMS the customer gets')).toHaveText('2')
  })

  test('an inbox stops the second SMS', async ({ page }) => {
    await page.getByRole('button', { name: 'With an inbox' }).click()
    await expect(tallyValue(page, 'SMS the customer gets')).toHaveText('1')
  })

  test('a crash right after the inbox commit loses the SMS', async ({ page }) => {
    await page.getByRole('button', { name: 'With an inbox' }).click()
    await page.getByRole('button', { name: /^Crash after this: Writes its notification row and the event id/ }).click()
    await expect(tallyValue(page, 'SMS the customer gets')).toHaveText('0')
    await expect(page.getByText(/Send the SMS before recording the inbox entry/)).toBeVisible()
  })

  test('switching to a dual write drops a crash point it no longer has, and Reset restores the start', async ({
    page,
  }) => {
    const crash = page.getByRole('figure', { name: 'Crash point' })
    await crash.getByRole('button', { name: /^Crash after this: Relay publishes the outbox row/ }).click()
    await crash.getByRole('button', { name: 'Dual write', exact: true }).click()
    await expect(crash.getByRole('button', { name: 'No crash' })).toHaveAttribute('aria-pressed', 'true')
    await crash.getByRole('button', { name: 'Reset' }).click()
    await expect(crash.getByRole('button', { name: 'Acknowledge after the work' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  test('a dual write that dies after the commit publishes nothing', async ({ page }) => {
    await page.getByRole('button', { name: 'Dual write, no outbox' }).click()
    await expect(tallyValue(page, 'Copies published')).toHaveText('0')
  })
})

test('the reroute saga steps through messages and compensates a failed courier assignment', async ({ page }) => {
  await page.goto('/#/saga')
  const saga = page.getByRole('figure', { name: 'Reroute saga' })
  const messages = saga.getByRole('list', { name: 'Messages sent so far' }).getByRole('listitem')
  await expect(messages.last()).toContainText('RouteRestored')
  await saga.getByRole('button', { name: 'Back' }).click()
  await expect(messages.last()).toContainText('RestoreRoute')
  await expect(
    saga.getByRole('table', { name: /State after message/ }).getByRole('row', { name: /Parcel service/ }),
  ).toContainText('REROUTE_PENDING')
  await saga.getByRole('button', { name: 'Choreography' }).click()
  await expect(messages.last()).toContainText('RouteRestored')
  await expect(messages.filter({ hasText: 'CourierAssignmentFailed' })).toHaveCount(1)
})

test('the saga stepper restarts on a new input, steps forward and shows the summary only at the end', async ({
  page,
}) => {
  await page.goto('/#/saga')
  const saga = page.getByRole('figure', { name: 'Reroute saga' })
  const counter = saga.getByText(/^Message \d+ of \d+$/)
  const summary = saga.locator('.saga-facts .verdict')
  await saga.getByRole('button', { name: 'Back' }).click()
  await expect(summary).toHaveCount(0)
  await saga.getByRole('button', { name: 'Choreography' }).click()
  await expect(counter).toHaveText('Message 5 of 5')
  await expect(summary).toBeVisible()
  await saga.getByRole('button', { name: 'Back' }).click()
  await saga.getByRole('button', { name: 'Back' }).click()
  await saga.getByRole('button', { name: 'Next' }).click()
  await expect(counter).toHaveText('Message 4 of 5')
  await expect(summary).toHaveCount(0)
  await saga.getByRole('button', { name: 'Show all' }).click()
  await expect(counter).toHaveText('Message 5 of 5')
  await expect(summary).toBeVisible()
})

test('the comparison filter narrows the brokers', async ({ page }) => {
  await page.goto('/#/choosing')
  await page.getByLabel('Append only at an expected version').check()
  await expect(page.getByText('2 of 13 brokers have this; the rest are dimmed.')).toBeVisible()
  await page.getByLabel('No servers to run').check()
  await expect(page.getByText('No broker has all of these; all 13 are dimmed.')).toBeVisible()
})

test('a broker link lands on its fact sheet', async ({ page }) => {
  await page.goto('/#/choosing')
  await page.getByRole('link', { name: 'KurrentDB' }).first().click()
  await expect(page).toHaveURL(/#\/brokers\/kurrentdb$/)
  await expect(page.getByRole('heading', { level: 4, name: /KurrentDB/ })).toBeInViewport()
})

test('the main interaction works by keyboard alone', async ({ page }) => {
  await page.goto('/#/delivery')
  const target = page.getByRole('button', { name: 'With an inbox' })
  await target.focus()
  await page.keyboard.press('Enter')
  await expect(target).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('link', { name: /^Next:/ }).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#\/failures$/)
  await expect(page.getByRole('heading', { level: 2, name: 'Poison messages and overload' })).toBeFocused()
})

test('a link to a spot in another section moves focus to that section’s heading', async ({ page }) => {
  await page.goto('/#/pitfalls')
  await page.getByRole('link', { name: 'the parcel history decision' }).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#\/choosing\/parcel-history$/)
  await expect(page.getByRole('heading', { level: 2, name: 'Choosing for the parcel system' })).toBeFocused()
})

test('the saga stepper stays focused and still at the end of the run', async ({ page }) => {
  await page.goto('/#/saga')
  const saga = page.getByRole('figure', { name: 'Reroute saga' })
  const counter = saga.getByText(/^Message \d+ of \d+$/)
  const next = saga.getByRole('button', { name: 'Next' })
  const endCounterText = await counter.textContent()
  await expect(next).toHaveAttribute('aria-disabled', 'true')
  await next.focus()
  await page.keyboard.press('Enter')
  await expect(counter).toHaveText(endCounterText ?? '')
  await expect(next).toBeFocused()
})

test('the saga stepper stays focused and still at message 0', async ({ page }) => {
  await page.goto('/#/saga')
  const saga = page.getByRole('figure', { name: 'Reroute saga' })
  const counter = saga.getByText(/^Message \d+ of \d+$/)
  const back = saga.getByRole('button', { name: 'Back' })
  const total = Number((await counter.textContent())?.match(/of (\d+)$/)?.[1])
  for (let i = 0; i < total; i++) await back.click()
  await expect(counter).toHaveText(`Message 0 of ${total}`)
  await expect(saga.getByRole('table', { name: 'State before any message' })).toBeVisible()
  await expect(back).toHaveAttribute('aria-disabled', 'true')
  await back.focus()
  await page.keyboard.press('Enter')
  await expect(counter).toHaveText(`Message 0 of ${total}`)
  await expect(back).toBeFocused()
})

test('a saga preset changes the failing step and keeps the chosen coordination', async ({ page }) => {
  await page.goto('/#/saga')
  const saga = page.getByRole('figure', { name: 'Reroute saga' })
  await expect(saga.getByRole('button', { name: 'Assign courier' })).toHaveAttribute('aria-pressed', 'true')
  // Choreography is not the default, so only a preset that keeps the mode leaves it chosen.
  await saga.getByRole('button', { name: 'Choreography' }).click()
  await saga.getByRole('button', { name: 'Everything succeeds' }).click()
  await expect(saga.getByRole('button', { name: 'Everything succeeds' })).toHaveAttribute('aria-pressed', 'true')
  await expect(saga.getByRole('button', { name: 'None', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(saga.getByRole('button', { name: 'Choreography' })).toHaveAttribute('aria-pressed', 'true')
  await expect(saga.getByRole('button', { name: 'Orchestration' })).toHaveAttribute('aria-pressed', 'false')
})

test('no section overflows sideways on a 375 px phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  for (const { id, heading } of SECTIONS) {
    await page.goto(`/#/${id}`)
    await expect(
      page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: heading, exact: true }),
    ).toHaveAttribute('aria-current', 'page')
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow, id).toBe(0)
    // Every block that scrolls sideways must be reachable and named for keyboard users.
    const unreachable = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('main *')]
        .filter((el) => ['auto', 'scroll'].includes(getComputedStyle(el).overflowX))
        .filter((el) => el.scrollWidth > el.clientWidth)
        .filter((el) => el.tabIndex !== 0 || !el.getAttribute('aria-label'))
        .map((el) => el.className),
    )
    expect(unreachable, id).toEqual([])
  }
})

test('the theme switch flips the theme and remembers it', async ({ page }) => {
  await page.goto('/')
  const before = await page.evaluate(() => document.documentElement.dataset.theme)
  await page.getByRole('button', { name: /theme$/ }).click()
  const after = await page.evaluate(() => document.documentElement.dataset.theme)
  expect(after).not.toBe(before)
  await page.reload()
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(after)
})

test('the page follows the system theme until the reader picks one', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme)
  // The app adds its listener in an effect; two frames after the first render, effects have run.
  await expect(page.getByRole('button', { name: /theme$/ })).toBeVisible()
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect.poll(theme).toBe('dark')
  await page.getByRole('button', { name: /theme$/ }).click()
  await expect.poll(theme).toBe('light')
  // Count the system changes the page receives; the app's own listener was added first, so it has run by then.
  let systemChangeCount = 0
  await page.exposeFunction('onSystemChange', () => {
    systemChangeCount += 1
  })
  await page.evaluate(() => {
    const notify = (window as Window & { onSystemChange?: () => void }).onSystemChange
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => notify?.())
  })
  const systemChanges = (count: number) => expect.poll(() => systemChangeCount).toBe(count)
  await page.emulateMedia({ colorScheme: 'light' })
  await systemChanges(1)
  await page.emulateMedia({ colorScheme: 'dark' })
  await systemChanges(2)
  expect(await theme()).toBe('light')
})

test('a second theme switch keeps transitions off until its own frames have passed', async ({ page }) => {
  await page.goto('/')
  // The second switch comes one frame after the first, when the first switch's last frame is still pending.
  // Only cancelling that frame keeps transitions off one frame later.
  const before = await page.evaluate(() => document.documentElement.dataset.theme)
  const { stillSwitching, theme } = await page.evaluate(async () => {
    const toggle = [...document.querySelectorAll('button')].find((b) => /theme$/.test(b.textContent ?? ''))
    const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    toggle?.click()
    await nextFrame()
    toggle?.click()
    await nextFrame()
    return {
      stillSwitching: document.documentElement.classList.contains('theme-switching'),
      theme: document.documentElement.dataset.theme,
    }
  })
  expect(stillSwitching).toBe(true)
  expect(theme).toBe(before)
  await expect(page.locator('html')).not.toHaveClass(/theme-switching/)
})

test('every link inside the page leads to a section and, if it names one, an element', async ({ page }) => {
  const sectionIds = SECTIONS.map((s) => s.id)
  const targets = new Set<string>()
  for (const id of sectionIds) {
    await page.goto(`/#/${id}`)
    await expect(page.locator('.section-heading')).toHaveId(`h-${id}`)
    const hrefs = await page
      .locator('main a[href^="#/"]')
      .evaluateAll((links) => links.map((a) => a.getAttribute('href') ?? ''))
    hrefs.forEach((href) => targets.add(href))
  }
  expect(targets.size).toBeGreaterThan(0)
  const broken: string[] = []
  for (const href of targets) {
    const [sectionId, ...rest] = href.replace(/^#\//, '').split('/')
    if (!sectionIds.includes(sectionId)) {
      broken.push(href)
      continue
    }
    if (rest.length === 0) continue
    await page.goto(`/${href}`)
    await expect(page.locator('.section-heading')).toHaveId(`h-${sectionId}`)
    if ((await page.locator(`[id="${rest.join('/')}"]`).count()) === 0) broken.push(href)
  }
  expect(broken).toEqual([])
})
