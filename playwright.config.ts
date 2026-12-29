import { defineConfig, type Project } from '@playwright/test';

/** Playwright has no profile for the iPhone 18 Pro and 17. Both are 402 x 874 points at 3x. */
const iphone = (width: number, height: number, deviceScaleFactor = 3): Project['use'] => ({
  browserName: 'webkit',
  viewport: { width, height },
  deviceScaleFactor,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
});
const PROJECTS: [string, Project['use']][] = [
  ['iphone-app', iphone(402, 874)],
  ['iphone-safari', iphone(402, 680)],
  ['iphone-small', iphone(320, 568, 2)],
  ['desktop', { browserName: 'chromium', viewport: { width: 1440, height: 900 } }],
];
const WORKERS = 6;

// One app with its own database per worker. e2e/helpers.ts gives each worker its address.
export default defineConfig({
  testDir: 'e2e',
  testMatch: process.env.npm_lifecycle_event === 'screenshots' ? 'screens.spec.ts' : 'app.spec.ts',
  outputDir: 'test-results',
  workers: WORKERS,
  fullyParallel: true,
  timeout: 45_000,
  expect: { timeout: 7_000 },
  reporter: [['list']],
  use: { screenshot: 'only-on-failure', locale: 'en-GB', timezoneId: 'Europe/Bucharest' },
  projects: PROJECTS.map(([name, use]) => ({ name, use })),
  webServer: Array.from({ length: WORKERS }, (_, i) => 4100 + i * 10).map((port) => ({
    command: `node e2e/serve.mjs ${port}`, url: `http://localhost:${port}/manifest.webmanifest`, reuseExistingServer: false, stdout: 'ignore' as const,
  })),
});
