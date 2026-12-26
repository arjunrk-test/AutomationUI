// @ts-check
import { test, expect, unique } from '../support/fixtures';
import { postSteps } from '../post/users.post.steps';
import { getSteps } from '../get/users.get.steps';
import { deleteSteps } from '../delete/users.delete.steps';

test('Flow: created users can be searched, and disappear after delete', { tag: ['@flow', '@search'] }, async ({ api }) => {
  const marker = unique();
  const created = [];

  await test.step('1. POST create two users that share a name', async () => {
    for (const role of ['admin', 'tester']) {
      created.push(await postSteps['POST create user'](api, { name: `Searchable ${marker} ${role}`, email: `${marker}.${role}@example.com`, role }));
    }
  });

  await test.step('2. GET search finds both users', async () => {
    const list = await getSteps['GET users list'](api, { search: marker });
    expect(list.total).toBe(2);
  });

  await test.step('3. DELETE both users', async () => {
    for (const user of created) await deleteSteps['DELETE user'](api, { id: user.id });
  });

  await test.step('4. GET search finds nothing', async () => {
    const list = await getSteps['GET users list'](api, { search: marker });
    expect(list.total).toBe(0);
  });
});
