// @ts-check

// Central place for everything API tests need: where the API is, its endpoints, and
// how to authenticate. API tests import from here instead of hard-coding URLs (the
// same idea as globalUrl.js for UI tests).
//
// Values come from environment variables (.env.local locally, secrets on CI), so the
// same tests can run against QA, UAT, etc.

export const API_BASE_URL = process.env.API_BASE_URL || '';

/** A ready-made token, if your API gives you one (sent as "Authorization: Bearer <token>"). */
export const API_TOKEN = process.env.API_TOKEN || '';

/** Login used to obtain a token when API_TOKEN isn't set (see tests/api/support/fixtures.js). */
export const API_CREDENTIALS = {
  username: process.env.API_USERNAME || '',
  password: process.env.API_PASSWORD || '',
};

// Examples for the demo API in sample-app/: replace them with your API's endpoints.
export const ENDPOINTS = {
  // The login endpoint used when API_TOKEN isn't set. Leave '' if the API needs no login.
  login: '/api/auth/login',

  users: '/api/users',
  /** @param {number | string} id */
  user: (id) => `/api/users/${id}`,
};
