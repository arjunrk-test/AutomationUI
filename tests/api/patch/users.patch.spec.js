// @ts-check
import { test, expect, unique } from '../support/fixtures';
import { postSteps } from '../post/users.post.steps';
import { deleteSteps } from '../delete/users.delete.steps';
import { patchSteps } from './users.patch.steps';

const newUser = () => ({ name: `Test User ${unique()}`, email: `test.${unique()}@example.com` });

test('PATCH /api/users/{id} changes only the fields sent', async ({ api }) => {
  const user = await postSteps['POST create user'](api, newUser());
  const updated = await patchSteps['PATCH update user'](api, { id: user.id, status: 'inactive' });
  expect(updated).toMatchObject({ name: user.name, email: user.email, status: 'inactive' });
  await deleteSteps['DELETE user'](api, { id: user.id });
});
