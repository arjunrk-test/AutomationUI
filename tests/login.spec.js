// @ts-check
import { test, expect } from '@playwright/test';
import { URLS } from '../utilities/globalUrl';
import { ELEMENTS } from '../utilities/globalElements';
import { CONSTANTS } from '../utilities/globalConstants';
import { loginAs } from '../utilities/globalActions';

// EXAMPLE tests for the demo app: replace them with your application's.

test('user can log in with valid credentials', { tag: '@login' }, async ({ page }) => {
  await loginAs(page, 'USER');

  await expect(page).toHaveURL(URLS.dashboard);
  await expect(page).toHaveTitle(CONSTANTS.dashboardPageTitle);
  await expect(ELEMENTS.signedInAs(page)).toHaveText(process.env.USER_USERNAME ?? '');
});

test('admin can log in with valid credentials', { tag: '@login' }, async ({ page }) => {
  await loginAs(page, 'ADMIN');

  await expect(page).toHaveURL(URLS.dashboard);
  await expect(ELEMENTS.signedInAs(page)).toHaveText(process.env.ADMIN_USERNAME ?? '');
});

test('user sees an error with a wrong password', { tag: '@login' }, async ({ page }) => {
  await page.goto(URLS.login);
  await ELEMENTS.usernameInput(page).fill('demo.user@example.com');
  await ELEMENTS.passwordInput(page).fill('wrong-password'); // not a real secret, so fill() is fine
  await ELEMENTS.loginButton(page).click();

  await expect(ELEMENTS.loginError(page)).toHaveText(CONSTANTS.invalidLoginMessage);
  await expect(page).toHaveTitle(CONSTANTS.loginPageTitle);
});
