import { defineConfig, devices } from '@playwright/test'

const PROD = '**/prod.spec.ts'

const desktop = {
  viewport: { width: 1440, height: 900 },
  launchOptions: {
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  },
}

export default defineConfig({
  testDir: 'e2e',
  // every worker draws the glass in a software renderer: more than three at once starve
  // each other into load timeouts
  workers: 3,
  use: { baseURL: 'http://localhost:5173' },
  webServer: [
    {
      command: 'npm run dev -- --port 5173',
      url: 'http://localhost:5173',
      reuseExistingServer: true,
    },
    // the production build, for prod.spec.ts; never reused, so that it is never stale
    {
      command: 'npm run build && npm run preview -- --port 4175 --strictPort',
      url: 'http://localhost:4175',
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
  projects: [
    {
      name: 'desktop',
      testIgnore: PROD,
      use: desktop,
    },
    {
      name: 'mobile',
      testIgnore: PROD,
      use: { ...devices['Pixel 7'], hasTouch: true },
    },
    {
      name: 'prod',
      testMatch: PROD,
      use: { ...desktop, baseURL: 'http://localhost:4175' },
    },
  ],
})
