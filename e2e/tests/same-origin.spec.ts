import { expect, test } from '@playwright/test'

const PAGES = ['/', '/example', '/data-tool', '/no-such-tool', '/dili-score']

// TB-13: every request goes to the app's own origin, and the content policy
// blocks nothing the app needs.
for (const path of PAGES) {
  test(`page ${path} loads only from its own origin, with no policy violations`, async ({
    page,
    baseURL,
  }) => {
    const origin = new URL(baseURL!).origin
    const foreign: string[] = []
    const errors: string[] = []

    page.on('request', (request) => {
      const url = request.url()
      if (url.startsWith('data:') || url.startsWith('blob:')) return
      if (new URL(url).origin !== origin) foreign.push(url)
    })
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    page.on('pageerror', (error) => errors.push(error.message))

    const response = await page.goto(path)
    await expect(page.getByRole('main')).toBeVisible()
    await page.waitForLoadState('networkidle')

    expect(response?.headers()['content-security-policy']).toContain("default-src 'self'")
    expect(foreign).toEqual([])
    expect(errors).toEqual([])
  })
}
