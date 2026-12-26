// @ts-check
import { test, expect } from '../support/fixtures';
import { call } from '../support/http';
import { ENDPOINTS } from '../../../utilities/globalApi';

test('OPTIONS /api/users lists the allowed methods', async ({ anonApi }) => {
  const res = await call(anonApi, 'OPTIONS', ENDPOINTS.users);
  expect(res.status).toBe(204);
  expect(res.headers.allow).toContain('POST');
});
