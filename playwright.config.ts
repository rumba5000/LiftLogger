import { defineConfig, devices } from '@playwright/test';

/** APP=legacy (default) runs the characterization suite against legacy/index.html; APP=dist against dist/index.html. */
const APP = process.env.APP === 'dist' ? 'dist' : 'legacy';

export default defineConfig({
  testDir: 'tests/e2e',
  // Baselines are shared between legacy and dist: dist must reproduce what legacy recorded.
  snapshotPathTemplate: '{testDir}/__snapshots__/{testFilePath}/{arg}{ext}',
  fullyParallel: true,
  workers: 4,
  reporter: [['list']],
  expect: { toHaveScreenshot: { maxDiffPixels: 0, animations: 'disabled', caret: 'hide' } },
  use: {
    baseURL: `http://localhost:4173/${APP}/index.html`,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    locale: 'en-US',
    timezoneId: 'America/New_York',
    colorScheme: 'dark',
    permissions: ['clipboard-read', 'clipboard-write'],
  },
  projects: [{ name: APP, use: { browserName: 'chromium', ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 } }],
  webServer: { command: 'node tests/serve.mjs', port: 4173, reuseExistingServer: true },
});
