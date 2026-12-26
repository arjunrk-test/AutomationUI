// @ts-check
import { defineConfig } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { browserProjects, loadSuite } from './utilities/browserPlan';

/* Settings and secrets for the tests (API_BASE_URL, API_TOKEN, ...) from .env.local.
 * Real environment variables (e.g. CI secrets) take priority over the file. */
const envFile = path.resolve(__dirname, '.env.local');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

/* The demo app in sample-app/, started only while the tests point at it. */
const SAMPLE_APP_URL = 'http://127.0.0.1:4599';
const usesSampleApp = [process.env.BASE_URL || SAMPLE_APP_URL, process.env.API_BASE_URL].includes(SAMPLE_APP_URL)
  && fs.existsSync(path.resolve(__dirname, 'sample-app', 'server.js'));

const testDir = path.resolve(__dirname, 'tests');

/* Suite to run (see test-plans/suites/). suite.bat sets this; without it every test runs. */
const suiteName = process.env.SUITE;
const suite = suiteName ? loadSuite(__dirname, testDir, suiteName) : undefined;
const suiteReports = `reports/${suiteName}`;

/**
 * @see https://playwright.dev/docs/test-configuration
 */
export default defineConfig({
  testDir,
  /* Run tests in files in parallel */
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only, unless the suite says otherwise */
  retries: suite?.retries ?? (process.env.CI ? 2 : 0),
  /* Opt out of parallel tests on CI, unless the suite says otherwise */
  workers: suite?.workers ?? (process.env.CI ? 1 : undefined),
  /* Reporter to use. See https://playwright.dev/docs/test-reporters
   * Suite runs write an HTML report, JUnit XML (like testng-results.xml), JSON
   * (read by the report email) and the dashboard to reports/<suite>/.
   * Plain runs write the HTML report to playwright-report/ and the dashboard to reports/local/. */
  reporter: suite
    ? [
        ['list'],
        ['html', { outputFolder: `${suiteReports}/html`, open: 'never' }],
        ['junit', { outputFile: `${suiteReports}/results.xml`, suiteName: suite.name }],
        ['json', { outputFile: `${suiteReports}/results.json` }],
        ['./reporters/dashboard-reporter.js', { outputFile: `${suiteReports}/dashboard.html`, htmlReport: 'html/index.html', suiteName: suite.name }],
      ]
    : [
        ['html'],
        ['./reporters/dashboard-reporter.js', { outputFile: 'reports/local/dashboard.html', htmlReport: '../../playwright-report/index.html' }],
      ],
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'on-first-retry',
    /* Shown in the dashboard and in the HTML report. */
    screenshot: 'only-on-failure',
  },

  webServer: usesSampleApp
    ? { command: 'node sample-app/server.js', url: SAMPLE_APP_URL, reuseExistingServer: true }
    : undefined,

  /* One project per browser (chrome, edge), plus "api" for the API tests in tests/api/.
   * Which UI tests run in which browser comes from test-plans/browsers.json,
   * narrowed to the suite's tests when SUITE is set. */
  projects: browserProjects(__dirname, testDir, suite),
});
