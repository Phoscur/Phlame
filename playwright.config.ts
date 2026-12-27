import { defineConfig, devices } from '@playwright/test';

/**
 * Read environment variables from file.
 * https://github.com/motdotla/dotenv
 */
// require('dotenv').config();

/* Set by the containerized runner (compose.test.yml): points at the `phlame` service
 * and disables the local webServer — the compose stack owns the server there. */
const baseURL = process.env.BASE_URL ?? 'http://localhost:4200';

/* The path the static build is made for and served under. The Pages workflow sets it to its
 * repository's own path, so the build it tests is the build it deploys. */
const staticBase = process.env.STATIC_BASE ?? '/Phlame/';
export const staticGame = `http://localhost:4300${staticBase}`;

/* One browser takes the pictures, or the three overwrite each other. The others leave the file out
 * instead of skipping its tests, which would count when CI splits a browser's tests into halves. */
const pictures = '**/screenshot.spec.ts';

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: './tests',
  /* Run tests in files in parallel */
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: 'html',
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('/')`. */
    baseURL,

    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'on-first-retry',
  },

  /* Configure projects for major browsers */
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },

    {
      name: 'firefox',
      testIgnore: pictures,
      use: { ...devices['Desktop Firefox'] },
    },

    {
      name: 'webkit',
      testIgnore: pictures,
      use: { ...devices['Desktop Safari'] },
    },

    /* Test against mobile viewports. */
    // {
    //   name: 'Mobile Chrome',
    //   use: { ...devices['Pixel 5'] },
    // },
    // {
    //   name: 'Mobile Safari',
    //   use: { ...devices['iPhone 12'] },
    // },

    /* Test against branded browsers. */
    // {
    //   name: 'Microsoft Edge',
    //   use: { ...devices['Desktop Edge'], channel: 'msedge' },
    // },
    // {
    //   name: 'Google Chrome',
    //   use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    // },
  ],

  /* Run the dev server before starting the tests (replaces start-server-and-test).
   * NODE_ENV=test is passed here directly (replaces cross-env), prefixing e2e session
   * files as data/session/test-*.json. Readiness probes /ready because / would create a
   * session file per poll. Locally a running dev server is reused; CI starts its own.
   * Skipped when BASE_URL is set — the compose stack runs the app service.
   * The second server is a plain file server for tests/static.spec.ts: the static build
   * under a sub-path, as GitHub Pages serves a project. */
  webServer: [
    ...(process.env.BASE_URL
      ? []
      : [
          {
            command: 'npm start',
            url: 'http://localhost:4200/ready',
            reuseExistingServer: !process.env.CI,
            env: { NODE_ENV: 'test', VITE_SANDBOX: 'on' },
            timeout: 60_000,
          },
        ]),
    {
      command: `npm run build:static -- --base ${staticBase} && npm run preview:static -- --base ${staticBase}`,
      url: staticGame,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
