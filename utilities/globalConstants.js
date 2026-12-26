// @ts-check

// Central place for fixed text and test data the UI tests use (page titles, messages, ...).
// Tests import from here instead of hard-coding strings:
//   await expect(page).toHaveTitle(CONSTANTS.dashboardPageTitle);
//
// Never put passwords here: they belong in .env.local.

export const CONSTANTS = {
  // Page titles (examples: replace with your application's)
  loginPageTitle: 'Demo App - Login',
  dashboardPageTitle: 'Demo App - Dashboard',

  // Messages
  invalidLoginMessage: 'Invalid email or password',

  // New user form data
  newUserRole: 'Developer',
  newUserStatus: 'Inactive',
  newUserStartDate: '26/11/2025',

  // Files to upload (they live in the "File Uploads" folder)
  sampleDocumentFile: 'sample-document.txt',
};
