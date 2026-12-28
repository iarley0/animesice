import { defineConfig } from '@playwright/test';

const fixturePort = process.env.MOCK_SOURCE_PORT || '4199';
const fixtureBaseUrl = `http://127.0.0.1:${fixturePort}`;

export default defineConfig({
  testDir: './test/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  reporter: 'list',
  use: {
    baseURL: fixtureBaseUrl,
  },
  projects: [
    {
      name: 'api',
      testMatch: /api\/.*\.spec\.ts/,
    },
    {
      name: 'backend-fast',
      testMatch: /fast\/.*\.spec\.ts/,
      grepInvert: /@full/,
    },
    {
      name: 'backend-full',
      testMatch: /full\/.*\.spec\.ts/,
      grep: /@full/,
    },
  ],
  webServer: {
    command: `MOCK_SOURCE_PORT=${fixturePort} node test/e2e/fixtures/mock-source-server.mjs`,
    url: `${fixtureBaseUrl}/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 15_000,
  },
});
