import { defineConfig } from '@playwright/test'

const apiPort = Number(process.env.E2E_API_PORT ?? 4000)
const webPort = Number(process.env.E2E_WEB_PORT ?? 5178)
if (![apiPort, webPort].every((port) => Number.isInteger(port) && port > 0 && port <= 65535)) {
  throw new Error('E2E_API_PORT and E2E_WEB_PORT must be valid TCP ports')
}

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? `http://127.0.0.1:${webPort}`,
    browserName: 'chromium',
    headless: true,
    viewport: { width: 390, height: 844 },
    launchOptions: {
      executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome-stable',
      args: ['--no-sandbox'],
    },
  },
  webServer: [
    {
      command: 'go run ./cmd/api',
      cwd: '../backend',
      // The simulator callback needs a signing secret; only local environments accept the public placeholder, so
      // the API is pinned to a local ENV unless the runner sets one.
      url: `http://127.0.0.1:${apiPort}/api/health/ready`,
      reuseExistingServer: !process.env.CI,
      env: {
        ENV: process.env.ENV ?? 'test',
        PORT: String(apiPort),
        PAYMENT_SIMULATOR_SECRET: process.env.PAYMENT_SIMULATOR_SECRET ?? 'dev-only-simulator-secret-change-me',
      },
      timeout: 120_000,
    },
    {
      command: `bunx --bun vite --host 127.0.0.1 --port ${webPort} --strictPort`,
      url: `http://127.0.0.1:${webPort}`,
      env: { VITE_API_BASE_URL: '/api', VITE_API_PROXY_TARGET: `http://127.0.0.1:${apiPort}` },
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
})
