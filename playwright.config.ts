import { defineConfig } from '@playwright/test'

const PORT = 4318

export default defineConfig({
  testDir: 'test/page',
  forbidOnly: true,
  // Every page draws with WebGL, in software on most build machines, so running many at once only slows them all.
  workers: 2,
  use: { baseURL: `http://localhost:${PORT}`, browserName: 'chromium' },
  webServer: { command: `npm run build && npm run preview -- --port ${PORT} --strictPort`, port: PORT },
})
