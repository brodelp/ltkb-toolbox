import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

// TB-10: no WCAG 2.1 AA violations on the tool list, the not-found page,
// fixture tools (including a tool whose data failed to load) and real tools.
const PAGES = ['/', '/example', '/data-tool', '/broken-data', '/no-such-tool', '/dili-score']
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']

// DILI Score in the states a user can reach beyond the empty form: every field
// valid, an invalid dose, and a shown result.
const DILI_STATES: [string, { dose: string; logP: string; rmf?: string; submit?: boolean }][] = [
  ['all fields valid', { dose: '100', logP: '3', rmf: 'Yes' }],
  ['an invalid dose', { dose: '-5', logP: '3' }],
  ['a shown result', { dose: '100', logP: '3', rmf: 'Yes', submit: true }],
]

for (const [name, state] of DILI_STATES) {
  test(`DILI Score with ${name} has no WCAG 2.1 AA violations`, async ({ page }) => {
    await page.goto('/dili-score')
    await page.getByLabel('Daily Dose (mg/day)').fill(state.dose)
    await page.getByLabel('Lipophilicity (i.e. logP)').fill(state.logP)
    if (state.rmf) await page.getByLabel('Reactive Metabolite Formation').selectOption(state.rmf)
    if (state.submit) {
      await page.getByRole('button', { name: 'Submit' }).click()
      await expect(page.getByRole('status').filter({ hasText: 'DILIscore:' })).toContainText(
        'risk',
      )
    }
    const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze()
    expect(
      violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
    ).toEqual([])
  })
}

for (const path of PAGES) {
  test(`page ${path} has no WCAG 2.1 AA violations`, async ({ page }) => {
    await page.goto(path)
    await expect(page.getByRole('main')).toBeVisible()
    await page.waitForLoadState('networkidle')
    const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze()
    expect(
      violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
    ).toEqual([])
  })
}

test('narrow window: no sideways scrolling, and the menu works and has no violations', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/')
  await expect(page.getByRole('main')).toBeVisible()
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)

  const menu = page.getByRole('button', { name: 'Menu', exact: true })
  await menu.click()
  await expect(menu).toHaveAttribute('aria-expanded', 'true')
  await expect(
    page.getByRole('navigation', { name: 'Tools' }).getByRole('link', { name: 'Example' }),
  ).toBeVisible()
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  expect(violations.map((v) => v.id)).toEqual([])
})

// RO2 in each state a user can reach: fresh, with a drug added, with an invalid
// input message showing, with a tooltip showing, and with the dataset request
// failing. The last is made by failing GET /api/ro2/drugs while the dataset file
// is present (a missing file is the shell's data-failure page, covered above).
// Each waits for the state it names before it scans, so it never scans a
// half-built page.
const RO2_STATES: [string, (page: Page) => Promise<void>][] = [
  ['fresh', async () => {}],
  [
    'a user drug added',
    async (page) => {
      await page.getByLabel('Name', { exact: true }).fill('X')
      await page.getByLabel('Daily dose (mg)', { exact: true }).fill('500')
      await page.getByLabel('logP', { exact: true }).fill('4.5')
      await page.getByRole('button', { name: 'GO', exact: true }).click()
      await expect(page.getByText('10 rows', { exact: true })).toBeVisible()
      await expect(page.getByRole('cell', { name: 'User drug', exact: true })).toBeVisible()
    },
  ],
  [
    'an invalid input message showing',
    async (page) => {
      await page.getByLabel('Daily dose (mg)', { exact: true }).fill('abc')
      await page.getByRole('button', { name: 'GO', exact: true }).click()
      await expect(page.getByText('Daily dose must be a number above zero.')).toBeVisible()
    },
  ],
  [
    'an invalid threshold message showing',
    async (page) => {
      await page.getByLabel('Threshold daily dose (mg)', { exact: true }).fill('0')
      await page.getByRole('button', { name: 'Set thresholds' }).click()
      await expect(page.getByText('Threshold dose must be a number above zero.')).toBeVisible()
    },
  ],
  [
    'the crosshair unlocked and a tooltip showing',
    async (page) => {
      await page.getByRole('button', { name: 'Move thresholds (locked)' }).click()
      await expect(page.getByRole('button', { name: 'Move thresholds (unlocked)' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      const box = (await page.locator('canvas').nth(1).boundingBox())!
      // FxHighHigh: dose 1000, logP 5, on the 56/16/16/48 margins of an 8.8 by 20 grid.
      const gw = box.width - 56 - 16
      const gh = box.height - 16 - 48
      await page.locator('canvas').nth(1).hover({
        position: { x: 56 + (6 / 8.8) * gw, y: 16 + (5 / 20) * gh },
      })
      await expect(page.getByRole('tooltip')).toHaveText('FxHighHigh(DD=1000 mg, logP=5)')
    },
  ],
]

for (const [state, reach] of RO2_STATES) {
  test(`RO2 with ${state} has no WCAG 2.1 AA violations`, async ({ page }) => {
    await page.goto('/ro2')
    await expect(page.getByRole('heading', { name: 'Rule-of-Two (RO2)', level: 1 })).toBeVisible()
    await expect(page.getByText('9 rows', { exact: true })).toBeVisible()
    await reach(page)
    const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze()
    expect(
      violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
    ).toEqual([])
  })
}

test('RO2 with the dataset request failing has no WCAG 2.1 AA violations', async ({ page }) => {
  await page.route('**/api/ro2/drugs', (route) => route.abort())
  await page.goto('/ro2')
  await expect(page.getByRole('heading', { name: 'Rule-of-Two (RO2)', level: 1 })).toBeVisible()
  await expect(page.getByRole('status', { name: 'Data status' })).toContainText(
    'The drug data could not be loaded.',
  )
  await expect(page.getByText('0 rows', { exact: true })).toBeVisible()
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze()
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([])
})
