// @ts-check
import { expect } from '@playwright/test';
import { ENDPOINTS } from '../../../utilities/globalApi';
import { call } from '../support/http';

export const patchSteps = {
  /** Changes some fields of a user. Params: { id } + the fields to change. Returns the user. */
  'PATCH update user': async (api, { id, ...changes }) => {
    const res = await call(api, 'PATCH', ENDPOINTS.user(id), { data: changes });
    expect(res.status, 'PATCH user should return 200').toBe(200);
    expect(res.body).toMatchObject({ id, ...changes });
    return res.body;
  },
};
