// @ts-check
import { test, unique } from '../support/fixtures';
import { postSteps } from '../post/users.post.steps';
import { getSteps } from '../get/users.get.steps';
import { deleteSteps } from './users.delete.steps';

const newUser = () => ({ name: `Test User ${unique()}`, email: `test.${unique()}@example.com` });

test('DELETE /api/users/{id} removes the user', async ({ api }) => {
  const user = await postSteps['POST create user'](api, newUser());
  await deleteSteps['DELETE user'](api, { id: user.id });
  await getSteps['GET user not found'](api, { id: user.id });
});
