// @ts-check
import { expect } from '@playwright/test';
import { ENDPOINTS } from '../../../utilities/globalApi';
import { call } from '../support/http';

export const putSteps = {
  /** Replaces a user. Params: { id } + all the user's fields. Returns the user. */
  'PUT replace user': async (api, { id, ...user }) => {
    const res = await call(api, 'PUT', ENDPOINTS.user(id), { data: user });
    expect(res.status, 'PUT user should return 200').toBe(200);
    expect(res.body).toMatchObject({ id, ...user });
    return res.body;
  },
};
