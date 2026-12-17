import { expect, test } from '@playwright/test'

// The shell's requirement scenarios (openspec/changes/toolbox-shell/specs), run
// against the real app with the fixture tools.

test('TB-01 the tool list shows each registered tool with name, description and link', async ({
  page,
}) => {
  await page.goto('/')
  const main = page.getByRole('main')
  for (const [name, route] of [
    ['Example', '/example'],
    ['Data tool', '/data-tool'],
    ['Broken data', '/broken-data'],
  ]) {
    await expect(main.getByRole('link', { name, exact: true })).toHaveAttribute('href', route)
  }
  await expect(main.getByText('A fixture tool without a dataset.')).toBeVisible()
})

test('TB-03 a tool route opens directly and survives a reload', async ({ page }) => {
  await page.goto('/example')
  await expect(page.getByRole('heading', { name: 'Example', level: 1 })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Example', level: 1 })).toBeVisible()
})

test('TB-04 navigation moves between tools and marks the current one', async ({ page }) => {
  await page.goto('/example')
  const nav = page.getByRole('navigation', { name: 'Tools' })
  await expect(nav.locator('[aria-current="page"]')).toHaveText('Example')
  await nav.getByRole('link', { name: 'Data tool' }).click()
  await expect(page).toHaveURL(/\/data-tool$/)
  await expect(nav.locator('[aria-current="page"]')).toHaveText('Data tool')
})

test('TB-05 an unknown route says Page not found inside the frame', async ({ page }) => {
  await page.goto('/no-such-tool')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Go to the tool list' })).toHaveAttribute('href', '/')
  await expect(page.getByRole('banner')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Tools' })).toBeVisible()
})

for (const [path, title] of [
  ['/', 'LTKB Toolbox'],
  ['/example', 'Example'],
  ['/no-such-tool', 'Page not found'],
]) {
  test(`TB-06 and TB-07 ${path} has a frame, a tab title and the policy link`, async ({
    page,
  }) => {
    await page.goto(path)
    await expect(page.getByRole('banner')).toBeVisible()
    await expect(page.getByRole('contentinfo')).toBeVisible()
    await expect(page).toHaveTitle(new RegExp(title))
    await expect(
      page.getByRole('link', { name: 'HHS Vulnerability Disclosure Policy' }),
    ).toHaveAttribute('href', /hhs\.gov/)
  })
}

test('TB-08 a tool with a dataset shows source, date and version', async ({ page }) => {
  await page.goto('/data-tool')
  const footer = page.getByRole('contentinfo')
  await expect(footer).toContainText('LTKB (test fixture)')
  await expect(footer).toContainText('2026-01-15')
  await expect(footer).toContainText(/App version:\s*\S+/)
})

test('TB-08 a tool without a dataset shows only the version', async ({ page }) => {
  await page.goto('/example')
  const footer = page.getByRole('contentinfo')
  await expect(footer).toContainText(/App version:\s*\S+/)
  await expect(footer).not.toContainText('Data source')
  await expect(footer).not.toContainText('Dataset date')
})

test('TB-17 a tool whose data did not load shows a message and keeps the navigation', async ({
  page,
}) => {
  await page.goto('/broken-data')
  await expect(
    page.getByText("This tool's data could not be loaded. Try again later."),
  ).toBeVisible()
  await expect(page.getByRole('main')).not.toContainText('Broken data content')
  await page
    .getByRole('navigation', { name: 'Tools' })
    .getByRole('link', { name: 'Example' })
    .click()
  await expect(page.getByRole('heading', { name: 'Example', level: 1 })).toBeVisible()
})

test('TB-16 the health check answers success', async ({ request }) => {
  const response = await request.get('/api/health')
  expect(response.status()).toBe(200)
  expect(await response.json()).toEqual({ status: 'ok' })
})

test('TB-12 a changing request is refused and no sign-in is asked for', async ({
  page,
  request,
}) => {
  for (const method of ['post', 'put', 'patch', 'delete'] as const) {
    const response = await request[method]('/api/meta')
    expect(response.status(), method).toBe(405)
  }
  await page.goto('/')
  await expect(page.getByRole('main')).toBeVisible()
  await expect(page.getByText(/sign in|log in/i)).toHaveCount(0)
})
