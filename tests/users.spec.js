// @ts-check
import { test, expect } from '@playwright/test';
import { ELEMENTS } from '../utilities/globalElements';
import { CONSTANTS } from '../utilities/globalConstants';
import { loginAs, fillDate, chooseOption, drawSignature, uploadFile, uniqueText } from '../utilities/globalActions';

// EXAMPLE tests for the demo app: a form that uses every shared action, and a data grid.

// If your application shifts dates in some time zones, fix the browser's time zone like this:
test.use({ timezoneId: 'UTC' });

test('admin can add a user and delete it again', async ({ page }) => {
  // Unique data, so parallel runs and retries never collide.
  const email = `ui.${uniqueText()}@example.com`;
  await loginAs(page, 'ADMIN');

  await test.step('Fill in and save the new user form', async () => {
    await ELEMENTS.addUserButton(page).click();
    await ELEMENTS.fullNameInput(page).fill('New Example User');
    await ELEMENTS.newUserEmailInput(page).fill(email);
    await chooseOption(page, ELEMENTS.roleDropdown(page), CONSTANTS.newUserRole);
    await fillDate(ELEMENTS.startDateInput(page), CONSTANTS.newUserStartDate);
    await ELEMENTS.radioOption(page, CONSTANTS.newUserStatus).check();
    await uploadFile(page, ELEMENTS.browseButton(page), CONSTANTS.sampleDocumentFile);
    await expect(ELEMENTS.uploadedFileName(page)).toHaveText(CONSTANTS.sampleDocumentFile);
    await drawSignature(page);
    await ELEMENTS.saveButton(page).click();
  });

  const row = ELEMENTS.gridRow(page, email);
  await test.step('The user is listed in the grid', async () => {
    await ELEMENTS.emailFilterInput(page).fill(email);
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('developer');
    await expect(row).toContainText(CONSTANTS.newUserStartDate);
    await expect(row).toContainText('inactive');
    await expect(row).toContainText(CONSTANTS.sampleDocumentFile);
  });

  await test.step('Delete the user', async () => {
    await ELEMENTS.deleteUserButton(row).click();
    await ELEMENTS.proceedButton(page).click();
    await expect(ELEMENTS.emptyGridMessage(page)).toBeVisible();
  });
});

test('new user form shows a message for every mandatory field', async ({ page }) => {
  await loginAs(page, 'ADMIN');
  await ELEMENTS.addUserButton(page).click();
  await ELEMENTS.saveButton(page).click();

  await expect(ELEMENTS.validationMessage(page, 'Full name is required')).toBeVisible();
  await expect(ELEMENTS.validationMessage(page, 'Email is required')).toBeVisible();
  await expect(ELEMENTS.validationMessage(page, 'Signature is required')).toBeVisible();
});
