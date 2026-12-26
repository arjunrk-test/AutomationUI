// @ts-check
import { test, expect, unique } from '../support/fixtures';
import { call } from '../support/http';
import { ENDPOINTS } from '../../../utilities/globalApi';
import { postSteps } from './users.post.steps';
import { deleteSteps } from '../delete/users.delete.steps';

const newUser = () => ({ name: `Test User ${unique()}`, email: `test.${unique()}@example.com` });

test('POST /api/users creates a user', async ({ api }) => {
  const data = newUser();
  const user = await postSteps['POST create user'](api, data);
  expect(user).toMatchObject({ ...data, status: 'active' });
  await deleteSteps['DELETE user'](api, { id: user.id });
});

test('POST /api/users rejects a missing email', async ({ api }) => {
  const res = await call(api, 'POST', ENDPOINTS.users, { data: { name: 'No Email' } });
  expect(res.status).toBe(400);
  expect(res.body.details).toContain('email is required');
});

test('POST /api/users rejects a duplicate email', async ({ api }) => {
  const res = await call(api, 'POST', ENDPOINTS.users, { data: { name: 'Copy', email: 'dana@example.com' } });
  expect(res.status).toBe(409);
});
