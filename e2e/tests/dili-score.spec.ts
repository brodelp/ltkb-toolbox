import { expect, test, type Page } from '@playwright/test'

// DILI Score acceptance criteria (dili-score/SPEC.md section 7 and the
// add-dili-score delta spec), run in a real browser against the built app.

const dose = (page: Page) => page.getByLabel('Daily Dose (mg/day)')
const logP = (page: Page) => page.getByLabel('Lipophilicity (i.e. logP)')
const rmf = (page: Page) => page.getByLabel('Reactive Metabolite Formation')
const submit = (page: Page) => page.getByRole('button', { name: 'Submit' })
const result = (page: Page) => page.getByRole('status').filter({ hasText: 'DILIscore:' })

async function fill(page: Page, values: { dose: string; logP: string; rmf?: 'Yes' | 'No' }) {
  await dose(page).fill(values.dose)
  await logP(page).fill(values.logP)
  if (values.rmf) await rmf(page).selectOption(values.rmf)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/dili-score')
  await expect(page.getByRole('heading', { name: 'DILI Score', level: 1 })).toBeVisible()
})

test('the tool is registered: listed, in the navigation, titled, version only in the footer', async ({
  page,
}) => {
  await expect(page).toHaveTitle(/DILI Score/)
  const nav = page.getByRole('navigation', { name: 'Tools' })
  await expect(nav.locator('[aria-current="page"]')).toHaveText('DILI Score')
  const footer = page.getByRole('contentinfo')
  await expect(footer).toContainText(/App version:\s*\S+/)
  await expect(footer).not.toContainText('Data source')
  await expect(footer).not.toContainText('Dataset date')

  await page.reload()
  await expect(page.getByRole('heading', { name: 'DILI Score', level: 1 })).toBeVisible()

  await page.goto('/')
  await expect(
    page.getByRole('main').getByRole('link', { name: 'DILI Score', exact: true }),
  ).toHaveAttribute('href', '/dili-score')
  await expect(page.getByText('Calculate a DILI severity score and risk tier for one drug.')).toBeVisible()
})

test('AC1 DS-06 DS-07 on load the form is empty, Submit is disabled and the result is pending', async ({
  page,
}) => {
  await expect(dose(page)).toHaveValue('')
  await expect(logP(page)).toHaveValue('')
  await expect(rmf(page)).toHaveValue('')
  await expect(submit(page)).toBeDisabled()
  await expect(result(page)).toHaveText('DILIscore: Waiting for input')
  for (const field of [dose(page), logP(page), rmf(page)]) {
    await expect(field).toHaveAccessibleDescription('Required')
    await expect(field).not.toHaveAttribute('aria-invalid', 'true')
  }
})

for (const [values, shown] of [
  [{ dose: '100', logP: '3', rmf: 'Yes' }, '6.31 (high risk)'],
  [{ dose: '100', logP: '3', rmf: 'No' }, '3.48 (moderate risk)'],
  [{ dose: '1', logP: '0', rmf: 'No' }, '0.00 (low risk)'],
  [{ dose: '0.5', logP: '0', rmf: 'No' }, '-0.42 (low risk)'],
] as const) {
  test(`AC2-4 DS-03 dose ${values.dose}, logP ${values.logP}, ${values.rmf} shows ${shown}`, async ({
    page,
  }) => {
    await fill(page, values)
    for (const field of [dose(page), logP(page), rmf(page)]) {
      await expect(field).toHaveAccessibleDescription('Valid')
    }
    await submit(page).click()
    await expect(result(page)).toHaveText(`DILIscore: ${shown}`)
    await expect(dose(page)).toHaveValue(values.dose)
  })
}

for (const bad of ['0', '0.0', '0.00', '-5']) {
  test(`AC5 DS-09 dose ${bad} is invalid with a reason and keeps Submit disabled`, async ({
    page,
  }) => {
    await fill(page, { dose: bad, logP: '3', rmf: 'Yes' })
    await expect(dose(page)).toHaveAttribute('aria-invalid', 'true')
    await expect(dose(page)).toHaveAccessibleDescription('Enter a number greater than 0')
    await expect(dose(page)).toHaveValue(bad)
    await expect(submit(page)).toBeDisabled()
  })
}

test('DS-07 DS-16 logP that is not a finite number is invalid with a reason', async ({ page }) => {
  for (const bad of ['abc', '1e400']) {
    await fill(page, { dose: '100', logP: bad, rmf: 'Yes' })
    await expect(logP(page)).toHaveAttribute('aria-invalid', 'true')
    await expect(logP(page)).toHaveAccessibleDescription('Enter a number, for example 100 or 2.5')
    await expect(submit(page)).toBeDisabled()
  }
  await logP(page).fill('')
  await expect(logP(page)).toHaveAccessibleDescription('Required')
})

test('DS-23 a single announced summary says what blocks Submit, and empties when ready', async ({
  page,
}) => {
  const summary = page.locator('#dili-blockers')
  await expect(summary).toHaveAttribute('role', 'status')
  await expect(summary).toHaveText(
    'Not ready to calculate. Daily Dose (mg/day): Required. Lipophilicity (i.e. logP): Required. Reactive Metabolite Formation: Required.',
  )
  await dose(page).fill('-5')
  await expect(summary).toHaveText(
    'Not ready to calculate. Daily Dose (mg/day): Enter a number greater than 0. Lipophilicity (i.e. logP): Required. Reactive Metabolite Formation: Required.',
  )
  await expect(dose(page)).toBeFocused()
  await fill(page, { dose: '100', logP: '3', rmf: 'Yes' })
  await expect(summary).toHaveText('')
  await expect(submit(page)).toBeEnabled()
})

test('D3 DS-07 every field is required, and logP keeps a keyboard with a minus key', async ({
  page,
}) => {
  for (const field of [dose(page), logP(page), rmf(page)]) {
    await expect(field).toHaveAttribute('aria-required', 'true')
  }
  await expect(dose(page)).toHaveAttribute('inputmode', 'decimal')
  await expect(logP(page)).not.toHaveAttribute('inputmode', 'decimal')
  await fill(page, { dose: '100', logP: '-2.5', rmf: 'No' })
  await expect(logP(page)).toHaveAccessibleDescription('Valid')
})

test('AC6 DS-12 editing an input after a result returns it to pending', async ({ page }) => {
  await fill(page, { dose: '100', logP: '3', rmf: 'Yes' })
  await submit(page).click()
  await expect(result(page)).toHaveText('DILIscore: 6.31 (high risk)')
  await logP(page).fill('4')
  await expect(result(page)).toHaveText('DILIscore: Waiting for input')
  await expect(logP(page)).toHaveValue('4')
})

test('AC8 DS-11 Enter in a valid form calculates without reloading the page', async ({ page }) => {
  await page.evaluate(() => ((window as unknown as { marker: string }).marker = 'same page'))
  await fill(page, { dose: '100', logP: '3', rmf: 'Yes' })
  await logP(page).press('Enter')
  await expect(result(page)).toHaveText('DILIscore: 6.31 (high risk)')
  expect(await page.evaluate(() => (window as unknown as { marker?: string }).marker)).toBe(
    'same page',
  )
})

test('DS-11 Enter in an invalid form shows no score', async ({ page }) => {
  await fill(page, { dose: '0', logP: '3', rmf: 'Yes' })
  await logP(page).press('Enter')
  await expect(result(page)).toHaveText('DILIscore: Waiting for input')
  await expect(dose(page)).toHaveValue('0')
})

test('DS-14 the mouse wheel over a focused dose does not change it', async ({ page }) => {
  await dose(page).fill('100')
  await dose(page).focus()
  await dose(page).hover()
  await page.mouse.wheel(0, 300)
  await page.mouse.wheel(0, -300)
  await expect(dose(page)).toHaveValue('100')
})

test('AC9 DS-18 reload clears everything, and nothing is stored or put in the address', async ({
  page,
  context,
}) => {
  await fill(page, { dose: '100', logP: '3', rmf: 'Yes' })
  await submit(page).click()
  await expect(result(page)).toHaveText('DILIscore: 6.31 (high risk)')

  expect(new URL(page.url()).pathname + new URL(page.url()).search + new URL(page.url()).hash).toBe(
    '/dili-score',
  )
  expect(await context.cookies()).toEqual([])
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0])

  await page.reload()
  await expect(dose(page)).toHaveValue('')
  await expect(logP(page)).toHaveValue('')
  await expect(rmf(page)).toHaveValue('')
  await expect(result(page)).toHaveText('DILIscore: Waiting for input')
})

test('DS-17 DS-19 submitting makes no network request and logs nothing', async ({ page }) => {
  await page.waitForLoadState('networkidle')
  const requests: string[] = []
  const logs: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  page.on('console', (message) => logs.push(message.text()))
  await fill(page, { dose: '100', logP: '3', rmf: 'Yes' })
  await submit(page).click()
  await expect(result(page)).toHaveText('DILIscore: 6.31 (high risk)')
  expect(requests).toEqual([])
  expect(logs).toEqual([])
})

test('AC10 DS-15 DS-22 the citation links to PubMed in a new tab without opener access', async ({
  page,
}) => {
  const link = page.getByRole('link', { name: /A Model to predict severity/ })
  await expect(link).toHaveAttribute('href', 'https://www.ncbi.nlm.nih.gov/pubmed/27302180')
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', /noopener/)
  await expect(link).toHaveAttribute('rel', /noreferrer/)
  await expect(link).toContainText('(opens in a new tab)')
})

test('DS-05 DS-20 DS-21 content appears in order with the formula, legend and note', async ({
  page,
}) => {
  const main = page.getByRole('main')
  await expect(main).toContainText(
    'DILIscore = 0.608 * loge(daily dose/mg) + 0.227 * logP + 2.833 * (RM formation = 1 if Yes or 0 if No)',
  )
  await expect(main.locator('sub')).toHaveText('e')
  await expect(main).toContainText('DILIscore: > 6, high risk; 3-6, moderate risk; < 3, low risk')
  await expect(main).toContainText('decided on the score before it is rounded')
  await expect(main).toContainText(
    'Chen, M., Borlak, J. and Tong, W. A Model to predict severity of drug-induced liver injury in humans.',
  )

  const order = await main.evaluate((el) => {
    const text = el.textContent ?? ''
    return ['Daily Dose (mg/day)', 'Lipophilicity (i.e. logP)', 'Reactive Metabolite Formation', 'Submit', 'DILIscore: Waiting', 'Formula and legend', 'References'].map(
      (s) => text.indexOf(s),
    )
  })
  expect(order.every((i) => i >= 0)).toBe(true)
  expect([...order].sort((a, b) => a - b)).toEqual(order)
  await expect(rmf(page).locator('option')).toHaveText(['Select an option', 'Yes', 'No'])
  await expect(rmf(page).locator('option').first()).toBeDisabled()
})
