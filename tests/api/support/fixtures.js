// @ts-check

// Fixtures for API tests. Import `test` and `expect` from here (not from
// '@playwright/test') in every API spec file:
//
//   import { test, expect } from '../support/fixtures';
//
//   test('GET /api/users returns users', async ({ api }) => { ... });
//
// Fixtures available in API tests:
//   api      a request context that sends the auth token (if the API needs one)
//   anonApi  a request context with no token, for testing 401 responses
//
// Both send requests to API_BASE_URL (utilities/globalApi.js), so tests use paths
// like '/api/users' rather than full URLs.

import { test as base, expect } from '@playwright/test';
import { API_BASE_URL, API_TOKEN, API_CREDENTIALS, ENDPOINTS } from '../../../utilities/globalApi';

/**
 * Gets the token the `api` fixture sends. ADAPT THIS to how your API authenticates:
 *   1. API_TOKEN set               → use it as is
 *   2. ENDPOINTS.login configured  → POST the credentials and read `token` from the response
 *   3. neither                     → no token (the API needs no authentication)
 * @param {import('@playwright/test').PlaywrightWorkerArgs['playwright']} playwright
 */
async function getToken(playwright) {
  if (API_TOKEN) return API_TOKEN;
  if (!ENDPOINTS.login) return '';
  const context = await playwright.request.newContext({ baseURL: API_BASE_URL });
  const response = await context.post(ENDPOINTS.login, { data: API_CREDENTIALS });
  if (!response.ok()) {
    throw new Error(`Login to ${API_BASE_URL}${ENDPOINTS.login} failed with ${response.status()}: ${await response.text()}`);
  }
  const body = await response.json();
  await context.dispose();
  // Change this if your API returns the token under another name (e.g. body.access_token).
  return body.token;
}

/**
 * @typedef {import('@playwright/test').APIRequestContext} APIRequestContext
 * @typedef {{ api: APIRequestContext, anonApi: APIRequestContext }} ApiFixtures
 * @typedef {{ token: string }} ApiWorkerFixtures
 */

/** @type {import('@playwright/test').TestType<import('@playwright/test').PlaywrightTestArgs & import('@playwright/test').PlaywrightTestOptions & ApiFixtures, import('@playwright/test').PlaywrightWorkerArgs & import('@playwright/test').PlaywrightWorkerOptions & ApiWorkerFixtures>} */
export const test = base.extend({
  // Gets the token once per worker and shares it with every test in that worker.
  token: [async ({ playwright }, use) => {
    if (!API_BASE_URL) throw new Error('API_BASE_URL is not set. Add it to .env.local (or as a CI secret).');
    await use(await getToken(playwright));
  }, { scope: 'worker' }],

  api: async ({ playwright, token }, use) => {
    const context = await playwright.request.newContext({
      baseURL: API_BASE_URL,
      extraHTTPHeaders: token ? { Authorization: `Bearer ${token}` } : {},
    });
    await use(context);
    await context.dispose();
  },

  anonApi: async ({ playwright }, use) => {
    const context = await playwright.request.newContext({ baseURL: API_BASE_URL });
    await use(context);
    await context.dispose();
  },
});

export { expect };

/** A value that is different every time, for unique names, emails, etc. */
export const unique = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
