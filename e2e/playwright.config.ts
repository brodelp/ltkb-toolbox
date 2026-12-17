import { defineConfig, devices } from '@playwright/test'

// Runs against the production-style app (FastAPI serving the built frontend
// with the fixture tools), not the Vite dev server.
export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  // One retry in CI (ci/e2e.sh sets CI=1). A test that passes on retry is reported as flaky, not hidden.
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.BASE_URL ?? 'http://built:8080',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
})
