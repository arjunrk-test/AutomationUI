// @ts-check
import { expect } from '@playwright/test';
import { ENDPOINTS } from '../../../utilities/globalApi';
import { call } from '../support/http';

export const headSteps = {
  /** Checks a user exists, without reading it. Params: { id }. Returns the response headers. */
  'HEAD user exists': async (api, { id }) => {
    const res = await call(api, 'HEAD', ENDPOINTS.user(id));
    expect(res.status, 'HEAD user should return 200').toBe(200);
    return res.headers;
  },

  /** Checks a user doesn't exist. Params: { id }. Returns the response headers. */
  'HEAD user missing': async (api, { id }) => {
    const res = await call(api, 'HEAD', ENDPOINTS.user(id));
    expect(res.status, 'HEAD missing user should return 404').toBe(404);
    return res.headers;
  },
};
