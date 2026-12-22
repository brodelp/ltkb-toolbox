import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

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
