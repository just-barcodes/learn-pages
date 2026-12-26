import { expect, test, type Page } from '@playwright/test'
import { PHONE } from '../viewports'

// The three interactions, driven the way a reader drives them, in both themes, on a desktop and on a
// phone. The unit tests cover the models; these check what the reader sees after each control.

const linkDown = (page: Page) => page.getByRole('region', { name: 'Site 14’s collector' })
const follow = (page: Page) => page.getByRole('region', { name: 'Follow QC_RESULTS_B2412-07.csv' })
const lineage = (page: Page) => page.getByRole('region', { name: 'Lineage of QC_RESULTS_B2412-07.csv' })
const cluster = (page: Page) => page.getByRole('region', { name: 'The central cluster and the SFTP drop zone' })
const explanation = (scope: ReturnType<typeof linkDown>) => scope.getByRole('region', { name: 'What just happened' })

/** On a phone the Follow panes sit behind buttons; on a desktop every pane shows at once and the buttons are hidden. */
async function showPane(scope: ReturnType<typeof follow>, name: string) {
  // The pane buttons render with the section, so once the section is visible their visibility is settled.
  await expect(scope).toBeVisible()
  const button = scope.getByRole('button', { name, exact: true })
  if (await button.isVisible()) await button.click()
}

const LAYOUTS = [
  { name: 'desktop', use: {} },
  { name: 'phone', use: { viewport: PHONE, hasTouch: true, isMobile: true } },
] as const

for (const colorScheme of ['light', 'dark'] as const) {
  for (const layout of LAYOUTS) {
    test.describe(`${colorScheme}, ${layout.name}`, () => {
      test.use({ colorScheme, ...layout.use })

      test.describe('Link down', () => {
        test.beforeEach(async ({ page }) => {
          await page.goto('/#link-down')
        })

        test('a six-hour outage fills the queues from the send backwards and says so', async ({ page }) => {
          const sim = linkDown(page)
          await sim.getByRole('button', { name: 'Link down six hours' }).click()
          const text = explanation(sim)
          await expect(text).toContainText('six hours with the link to the centre down')
          await expect(text).toContainText('mapped reached its size threshold of 1 GB')
          await expect(text).toContainText('NiFi stopped scheduling JoltTransformRecord')
          await expect(sim.locator('.proc.is-held')).toHaveCount(3)
          await expect(sim.locator('.queue[data-conn="mapped"] .queue-flag').first()).toHaveText(
            layout.name === 'phone' ? 'full' : 'full: back pressure',
            { useInnerText: true },
          )
        })

        test('one 2 GB export passes the size threshold of fetched on its own', async ({ page }) => {
          const sim = linkDown(page)
          await sim.getByRole('button', { name: 'One 2 GB historian export' }).click()
          await expect(explanation(sim)).toContainText(
            'fetched reached its size threshold of 1 GB, so NiFi stopped scheduling FetchFile',
          )
          await expect(sim.locator('.proc.is-held')).toHaveCount(1)
        })

        test('each time step explains itself and clears the preset highlight', async ({ page }) => {
          const sim = linkDown(page)
          const preset = sim.getByRole('button', { name: 'Normal day' })
          await expect(preset).toHaveAttribute('aria-pressed', 'true')
          await sim.getByRole('button', { name: 'Link down', exact: true }).click()
          await sim.getByRole('button', { name: '+30 min' }).click()
          await expect(preset).toHaveAttribute('aria-pressed', 'false')
          const text = explanation(sim)
          await expect(text).toContainText('+30 min: the clock moved from 3 h 00 min to 3 h 30 min.')
          await expect(text).toContainText('PublishKafka sent nothing')
          await expect(text).toContainText('mapped grew from 762 to 1,524 FlowFiles')
          await expect(sim.locator('.queue[data-conn="mapped"] .queue-delta')).toContainText('+762')
          await sim.getByRole('button', { name: '+6 h' }).click()
          await expect(text).toContainText('+6 h: 12 steps of 30 minutes')
          await expect(text).toContainText('fetched reached')
        })

        for (const button of ['+30 min', '+6 h']) {
          test(`${button} alone clears the preset highlight`, async ({ page }) => {
            const sim = linkDown(page)
            const preset = sim.getByRole('button', { name: 'Normal day' })
            await expect(preset).toHaveAttribute('aria-pressed', 'true')
            await sim.getByRole('button', { name: button }).click()
            await expect(preset).toHaveAttribute('aria-pressed', 'false')
          })
        }

        test('restart and undo say what they did', async ({ page }) => {
          const sim = linkDown(page)
          await sim.getByRole('button', { name: 'Link down six hours' }).click()
          await sim.getByRole('button', { name: 'Restart NiFi' }).click()
          await expect(explanation(sim)).toContainText(/All [\d,]+ queued FlowFiles came back/)
          await expect(sim.getByRole('button', { name: 'Link down six hours' })).toHaveAttribute(
            'aria-pressed',
            'false',
          )
          await sim.getByRole('button', { name: 'Undo step' }).click()
          await expect(explanation(sim)).toContainText('Undid the restart')
        })

        test('Undo at the first state is marked off by its border and a note, not only by opacity', async ({
          page,
        }) => {
          const sim = linkDown(page)
          const undo = sim.getByRole('button', { name: 'Undo step' })
          for (let i = 0; i < 6; i++) await undo.click()
          await expect(undo).toHaveAttribute('aria-disabled', 'true')
          await expect(undo).toHaveCSS('border-top-style', 'dashed')
          await expect(sim.getByText('Undo is off: this is the earliest state kept.')).toBeVisible()
          await expect(undo).toHaveCSS('opacity', '1')
        })

        test('expiration deletes only once a FlowFile is old enough', async ({ page }) => {
          const sim = linkDown(page)
          await sim.getByRole('button', { name: 'Link down', exact: true }).click()
          await sim.getByLabel('FlowFile Expiration on mapped').selectOption('240')
          await expect(explanation(sim)).toContainText('FlowFile Expiration on mapped is 4 hours')
          await sim.getByRole('button', { name: '+30 min' }).click()
          await expect(explanation(sim)).toContainText('so it deleted nothing')
          await expect(explanation(sim)).not.toContainText('Expiration deleted')
          await sim.getByRole('button', { name: 'Expiration one hour' }).click()
          await expect(explanation(sim)).toContainText(/Expiration deleted [\d,]+ FlowFiles from mapped/)
          await expect(explanation(sim)).toContainText('it never reaches a threshold')
          await expect(sim.locator('.ld-expired')).toBeVisible()
        })

        test('switching the prioritizer off says the queue goes back to arrival order', async ({ page }) => {
          const sim = linkDown(page)
          const select = sim.getByLabel('Prioritizer on mapped')
          await select.selectOption('priority')
          await expect(explanation(sim)).toContainText('mapped sends quality results first')
          await select.selectOption('none')
          await expect(explanation(sim)).toContainText('sends in arrival order')
        })

        test('the explanation is on screen together with the queue that changed', async ({ page }) => {
          const sim = linkDown(page)
          await sim.getByRole('button', { name: 'Link down', exact: true }).click()
          await sim.getByRole('button', { name: '+30 min' }).click()
          await expect(explanation(sim)).toContainText('mapped grew')
          const mapped = sim.locator('.queue[data-conn="mapped"]')
          await mapped.scrollIntoViewIfNeeded()
          await expect(mapped).toBeInViewport()
          await expect(explanation(sim).getByText(/mapped grew/)).toBeInViewport()
          // Below 900 px the text sits under the whole model, not beside it. Both edges come from one frame.
          if ((page.viewportSize()?.width ?? 0) < 900) {
            const textBelowModel = () =>
              sim.evaluate((root) => {
                const model = root.querySelector('.ld-flow')?.getBoundingClientRect()
                const text = root.querySelector('.explain')?.getBoundingClientRect()
                return !!model && !!text && text.top >= model.bottom
              })
            await expect.poll(textBelowModel).toBe(true)
          }
          // The sticky time bar must not cover the sentence: the topmost element at its centre is the sentence.
          const line = explanation(sim).getByText(/mapped grew/)
          const covered = await line.evaluate((el) => {
            const r = el.getBoundingClientRect()
            const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
            return !(top && el.contains(top))
          })
          expect(covered).toBe(false)
        })
      })

      test.describe('Follow one result', () => {
        test('the clone shares the bytes and the mapping writes new ones', async ({ page }) => {
          await page.goto('/#flowfile')
          const sim = follow(page)
          const next = sim.getByRole('button', { name: 'Next step' })
          for (let i = 0; i < 4; i++) await next.click()
          await expect(sim.getByText('Step 5 of 11')).toBeVisible()
          await expect(sim.locator('.fr-text')).toContainText('no bytes are copied')
          await showPane(sim, 'Content repository')
          await expect(sim.locator('[data-claim="c1"]')).toContainText('referenced by FlowFile A and B')
          await next.click()
          await expect(sim.locator('[data-claim="c2"]')).toContainText('referenced by FlowFile C')
          await expect(sim.locator('[data-claim="c1"]')).toContainText('referenced by FlowFile B')
          await showPane(sim, 'Provenance events')
          await expect(sim.locator('.prov')).toContainText('FORK')
          await sim.getByRole('button', { name: 'Last step' }).click()
          await expect(sim.getByRole('button', { name: 'Next step' })).toHaveAttribute('aria-disabled', 'true')
          await expect(sim.getByRole('button', { name: 'Last step' })).toBeFocused()
        })

        test('lineage and replay follow retention', async ({ page }) => {
          await page.goto('/#provenance')
          const sim = lineage(page)
          await expect(sim.locator('.evt-detail')).toContainText('Send raw')
          await expect(sim.getByRole('button', { name: 'Replay' })).toHaveAttribute('aria-disabled', 'false')
          await sim.getByRole('button', { name: 'Replay' }).click()
          await expect(sim.locator('.replayed')).toContainText('REPLAY event')
          await sim.getByRole('button', { name: '2 days' }).click()
          await expect(sim.locator('.lineage-gone')).toContainText('aged off')
          await sim.getByRole('button', { name: /^Raised/ }).click()
          await sim.getByRole('button', { name: '10 days' }).click()
          await expect(sim.getByRole('button', { name: 'Replay' })).toHaveAttribute('aria-disabled', 'true')
          await expect(sim.locator('.evt-detail')).toContainText('content archive keeps bytes for 7 days')
          await sim.getByRole('button', { name: /JOIN/ }).click()
          await expect(sim.locator('.evt-detail')).toContainText('Merge results')
        })
      })

      test.describe('Where the FlowFiles are', () => {
        test.beforeEach(async ({ page }) => {
          await page.goto('/#cluster')
        })

        test('a powered-off node keeps its FlowFiles and partitioned data waits for it', async ({ page }) => {
          const sim = cluster(page)
          await sim.getByRole('button', { name: 'Power off node-2' }).click()
          await expect(explanation(sim)).toContainText('stay on its own disk')
          await expect(sim.locator('[data-node="node-2"]')).toContainText('powered off')
          await sim.getByRole('button', { name: '12 files arrive, ListSFTP runs' }).click()
          await expect(explanation(sim)).toContainText('wait on the sending node’s disk')
          await expect(sim.locator('[data-node="node-1"]')).toContainText('Waiting for node-2: 3')
          await sim.getByRole('button', { name: 'Offload node-2' }).click()
          await expect(explanation(sim)).toContainText('cannot receive the offload request')
          await sim.getByRole('button', { name: 'Power on node-2' }).click()
          await expect(explanation(sim)).toContainText('rejoined the cluster')
        })

        test('round robin skips the dead node', async ({ page }) => {
          const sim = cluster(page)
          await sim.getByRole('button', { name: 'Round robin' }).click()
          await sim.getByRole('button', { name: 'Power off node-3' }).click()
          await sim.getByRole('button', { name: '12 files arrive, ListSFTP runs' }).click()
          await expect(explanation(sim)).toContainText('skipped any node it cannot reach')
          await expect(sim.locator('[data-node="node-1"]')).not.toContainText('Waiting for')
        })

        test('listing on all nodes writes duplicates', async ({ page }) => {
          const sim = cluster(page)
          await sim.getByRole('button', { name: 'All nodes' }).click()
          await sim.getByRole('button', { name: '12 files arrive, ListSFTP runs' }).click()
          await expect(explanation(sim)).toContainText('36 FlowFiles for 12 files')
          for (let i = 0; i < 8; i++) await sim.getByRole('button', { name: 'Nodes process one round' }).click()
          await expect(sim.locator('.cl-dups')).toHaveText(', 24 of them duplicates')
        })
      })
    })
  }
}
