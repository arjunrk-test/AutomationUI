// @ts-check

// Central place for every URL used in the UI tests.
// Tests import from here instead of hard-coding URLs:
//   await page.goto(URLS.login);

// Set BASE_URL in .env.local to test your application (or QA, UAT, ...).
// Without it, the tests use the demo app in sample-app/.
export const BASE_URL = (process.env.BASE_URL || 'http://127.0.0.1:4599').replace(/\/+$/, '');

export const URLS = {
  // Replace these examples with your application's pages.
  login: `${BASE_URL}/login`,
  dashboard: `${BASE_URL}/dashboard`,
};
