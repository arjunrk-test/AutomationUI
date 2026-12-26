// @ts-check
import { expect } from '@playwright/test';
import { ENDPOINTS } from '../../../utilities/globalApi';
import { call } from '../support/http';

export const deleteSteps = {
  /** Deletes a user. Params: { id }. Returns nothing. */
  'DELETE user': async (api, { id }) => {
    const res = await call(api, 'DELETE', ENDPOINTS.user(id));
    expect(res.status, 'DELETE user should return 204').toBe(204);
    expect(res.body).toBe('');
  },
};
