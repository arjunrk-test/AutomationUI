// @ts-check

// Central place for every element (locator) used in the UI tests.
// Each entry takes the Playwright `page` and returns a locator, so tests can do:
//   await ELEMENTS.loginButton(page).click();
//
// Group entries by page with a comment, and prefer locators that describe what the
// user sees (getByRole, getByLabel, getByText) over CSS. See docs/03-writing-tests.md.

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {import('@playwright/test').Locator} Locator */

export const ELEMENTS = {
  // ---------- Shared: useful in most applications ----------

  /** An option of an open dropdown. @param {Page} page @param {string} name */
  dropdownOption: (page, name) => page.getByRole('option', { name, exact: true }),

  /** @param {Page} page @param {string} name */
  radioOption: (page, name) => page.getByRole('radio', { name, exact: true }),

  /** @param {Page} page */
  saveButton: (page) => page.getByRole('button', { name: 'Save', exact: true }),

  /** The confirm button of a "are you sure?" popup. @param {Page} page */
  proceedButton: (page) => page.getByRole('button', { name: 'Proceed', exact: true }),

  // A grid data row containing the given text (e.g. an email). Checking the text, not
  // just taking the first row, guards against using a row from before a filter applied.
  /** @param {Page} page @param {string} text */
  gridRow: (page, text) => page.getByRole('row')
    .filter({ has: page.getByRole('gridcell') })
    .filter({ hasText: text }),

  // ---------- Login page (example: replace with your application's elements) ----------

  /** @param {Page} page */
  usernameInput: (page) => page.getByLabel('Email'),

  /** @param {Page} page */
  passwordInput: (page) => page.getByLabel('Password'),

  /** @param {Page} page */
  loginButton: (page) => page.getByRole('button', { name: 'Log in' }),

  /** @param {Page} page */
  loginError: (page) => page.getByRole('alert'),

  // ---------- Dashboard (example) ----------

  /** @param {Page} page */
  signedInAs: (page) => page.getByTestId('signed-in-as'),

  /** @param {Page} page */
  addUserButton: (page) => page.getByRole('button', { name: 'Add user' }),

  /** @param {Page} page */
  emailFilterInput: (page) => page.getByLabel('Filter by email'),

  // An element inside a row: pass the row, not the page.
  /** @param {Locator} row */
  deleteUserButton: (row) => row.getByRole('button', { name: 'Delete user' }),

  /** @param {Page} page */
  emptyGridMessage: (page) => page.getByText('Showing 0 users', { exact: true }),

  // ---------- New user form (example) ----------

  /** @param {Page} page */
  fullNameInput: (page) => page.getByLabel('Full name'),

  /** @param {Page} page */
  newUserEmailInput: (page) => page.getByRole('textbox', { name: 'Email *' }),

  /** @param {Page} page */
  roleDropdown: (page) => page.getByRole('combobox', { name: 'Role' }),

  /** @param {Page} page */
  startDateInput: (page) => page.getByLabel('Start date'),

  /** @param {Page} page */
  browseButton: (page) => page.getByRole('button', { name: 'Browse...' }),

  /** @param {Page} page */
  uploadedFileName: (page) => page.getByTestId('uploaded-file'),

  /** @param {Page} page */
  signatureCanvas: (page) => page.locator('canvas'),

  /** @param {Page} page @param {string} text */
  validationMessage: (page, text) => page.getByText(text, { exact: true }),
};
