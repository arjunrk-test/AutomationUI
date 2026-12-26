// @ts-check
import { expect } from '@playwright/test';
import { ENDPOINTS } from '../../../utilities/globalApi';
import { call } from '../support/http';

export const postSteps = {
  /** Creates a user. Params: { name, email, role?, status? }. Returns the new user (with its id). */
  'POST create user': async (api, user) => {
    const res = await call(api, 'POST', ENDPOINTS.users, { data: user });
    expect(res.status, 'POST user should return 201').toBe(201);
    expect(res.body).toMatchObject({ name: user.name, email: user.email });
    return res.body;
  },
};
