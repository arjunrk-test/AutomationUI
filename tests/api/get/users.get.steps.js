// @ts-check
import { expect } from '@playwright/test';
import { ENDPOINTS } from '../../../utilities/globalApi';
import { call } from '../support/http';

export const getSteps = {
  /** Reads a user. Params: { id }. Returns the user. */
  'GET user by id': async (api, { id }) => {
    const res = await call(api, 'GET', ENDPOINTS.user(id));
    expect(res.status, 'GET user should return 200').toBe(200);
    expect(res.body.id).toBe(id);
    return res.body;
  },

  /** Checks a user doesn't exist. Params: { id }. Returns the error body. */
  'GET user not found': async (api, { id }) => {
    const res = await call(api, 'GET', ENDPOINTS.user(id));
    expect(res.status, 'GET missing user should return 404').toBe(404);
    return res.body;
  },

  /** Lists users. Params (optional): { role, search }. Returns { total, data }. */
  'GET users list': async (api, params = {}) => {
    const res = await call(api, 'GET', ENDPOINTS.users, { params });
    expect(res.status, 'GET users should return 200').toBe(200);
    return res.body;
  },
};
