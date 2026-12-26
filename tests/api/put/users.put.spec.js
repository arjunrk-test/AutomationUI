// @ts-check
import { test, expect, unique } from '../support/fixtures';
import { postSteps } from '../post/users.post.steps';
import { deleteSteps } from '../delete/users.delete.steps';
import { putSteps } from './users.put.steps';

const newUser = () => ({ name: `Test User ${unique()}`, email: `test.${unique()}@example.com` });

test('PUT /api/users/{id} replaces the whole user', async ({ api }) => {
  const user = await postSteps['POST create user'](api, { ...newUser(), role: 'developer' });
  // role isn't sent, so it goes back to the default.
  const replaced = await putSteps['PUT replace user'](api, { id: user.id, ...newUser() });
  expect(replaced.role).toBe('tester');
  await deleteSteps['DELETE user'](api, { id: user.id });
});
