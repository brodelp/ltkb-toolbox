import { expect, test } from '@playwright/test'

// TB-10: the first Tab stop is a skip link, navigation links are reachable in a
// logical order, and keyboard focus is always visible.

async function focusedText(page: import('@playwright/test').Page) {
  return page.evaluate(() => document.activeElement?.textContent?.trim() ?? '')
}

test('the first Tab stop is the skip link, and it works', async ({ page }) => {
  await page.goto('/example')
  await expect(page.getByRole('main')).toBeVisible()
  await page.keyboard.press('Tab')
  expect(await focusedText(page)).toBe('Skip to main content')
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeVisible()

  await page.keyboard.press('Enter')
  await expect(page.locator('#main-content')).toBeFocused()
})

test('navigation links come next, in order', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('main')).toBeVisible()
  // Real tools are listed too, so check the fixture tools by name, in order,
  // and that Tab visits every navigation link in the order shown.
  const navLinks = (
    await page.getByRole('navigation', { name: 'Tools' }).getByRole('link').allTextContents()
  ).map((text) => text.trim())
  expect(navLinks[0]).toBe('Tool list')
  expect(navLinks.filter((n) => ['Example', 'Data tool', 'Broken data'].includes(n))).toEqual([
    'Example',
    'Data tool',
    'Broken data',
  ])
  const seen: string[] = []
  for (let i = 0; i < 2 + navLinks.length; i++) {
    await page.keyboard.press('Tab')
    seen.push(await focusedText(page))
  }
  expect(seen).toEqual([
    'Skip to main content',
    expect.stringContaining('LTKB Toolbox'),
    ...navLinks,
  ])
})

test('the focused element has a visible focus indicator', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('main')).toBeVisible()
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Tab')
    const indicator = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement
      const s = getComputedStyle(el)
      return {
        outline: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0,
        shadow: s.boxShadow !== 'none',
      }
    })
    expect(indicator.outline || indicator.shadow).toBe(true)
  }
})

test('a link can be followed with the keyboard alone', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('main')).toBeVisible()
  const link = page.getByRole('navigation', { name: 'Tools' }).getByRole('link', { name: 'Example' })
  await link.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/example$/)
  await expect(page.getByRole('heading', { name: 'Example' })).toBeVisible()
})
