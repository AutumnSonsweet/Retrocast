import { defineConfig } from '@playwright/test';

// E2E_PORT runs the tests on their own server, beside a preview already open on 5175.
const PORT = Number(process.env.E2E_PORT) || 5175;
const BESIDE = process.env.E2E_PORT ? ' --bypass-lock' : '';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/Retrocast/`,
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'mobile',
      use: {
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    command: `npx vite preview --port ${PORT} --strictPort${BESIDE}`,
    url: `http://localhost:${PORT}/Retrocast/`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
