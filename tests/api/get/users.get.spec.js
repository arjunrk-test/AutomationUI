// @ts-check
import { test, expect } from '../support/fixtures';
import { call } from '../support/http';
import { ENDPOINTS } from '../../../utilities/globalApi';
import { getSteps } from './users.get.steps';

test('GET /api/users filters by role', async ({ api }) => {
  const list = await getSteps['GET users list'](api, { role: 'admin' });
  expect(list.data.length).toBeGreaterThan(0);
  expect(list.data.every((/** @type {any} */ u) => u.role === 'admin')).toBe(true);
});

test('GET /api/users/{id} returns 404 for an unknown user', async ({ api }) => {
  await getSteps['GET user not found'](api, { id: 999999 });
});

test('GET /api/users requires a token', async ({ anonApi }) => {
  const res = await call(anonApi, 'GET', ENDPOINTS.users);
  expect(res.status).toBe(401);
});
