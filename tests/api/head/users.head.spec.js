// @ts-check
import { test, expect } from '../support/fixtures';
import { headSteps } from './users.head.steps';

test('HEAD /api/users/{id} returns headers only', async ({ api }) => {
  const headers = await headSteps['HEAD user exists'](api, { id: 1 });
  expect(headers['content-type']).toContain('application/json');
});
