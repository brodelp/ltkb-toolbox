import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// The dev server runs in a container on a Windows bind mount, which does not
// deliver file-change events, so it polls. The `server` options apply to `vite`
// (dev) only and never to the production build.
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:8000'

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    watch: { usePolling: true, interval: 300 },
    proxy: { '/api': { target: apiTarget } },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
})
